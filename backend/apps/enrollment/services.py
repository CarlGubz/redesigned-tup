"""Business rules for enrollment: validation, seat reservation, workflow and assessment."""
from __future__ import annotations

from dataclasses import dataclass, field
from decimal import Decimal

from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone

from apps.accounts.models import User
from apps.content.models import Program

from .models import (
    REQUIRED_DOCUMENTS,
    EnrollmentApplication,
    EnrollmentDocument,
    Section,
    StatusLog,
)

S = EnrollmentApplication.Status

# who can move an application from one status to another
STUDENT_TRANSITIONS: dict[str, set[str]] = {
    S.DRAFT: {S.SUBMITTED, S.CANCELLED},
    S.FOR_REVISION: {S.SUBMITTED, S.CANCELLED},
    S.SUBMITTED: {S.CANCELLED},
}
REGISTRAR_TRANSITIONS: dict[str, set[str]] = {
    S.SUBMITTED: {S.UNDER_REVIEW, S.FOR_REVISION, S.REJECTED},
    S.UNDER_REVIEW: {S.FOR_PAYMENT, S.ENROLLED, S.FOR_REVISION, S.REJECTED},
    S.FOR_PAYMENT: {S.ENROLLED, S.FOR_REVISION},
}
REMARKS_REQUIRED = {S.FOR_REVISION, S.REJECTED}


class EnrollmentError(Exception):
    def __init__(self, errors: list[str] | str):
        self.errors = [errors] if isinstance(errors, str) else errors
        super().__init__("; ".join(self.errors))


def seats_taken_q() -> Q:
    return Q(items__application__status__in=EnrollmentApplication.SEAT_HOLDING)


def sections_with_seats(qs=None):
    qs = qs if qs is not None else Section.objects.all()
    return qs.select_related("subject", "term").annotate(seats_taken=Count("items", filter=seats_taken_q()))


def missing_requirements(app: EnrollmentApplication) -> list[str]:
    """Human-readable list of what's still missing before the application can be submitted."""
    missing: list[str] = []
    required_fields = {
        "birth_date": "Date of birth",
        "sex": "Sex",
        "address": "Home address",
        "contact_number": "Contact number",
        "guardian_name": "Parent/guardian name",
        "guardian_contact": "Parent/guardian contact number",
    }
    if app.student_type in {EnrollmentApplication.StudentType.FRESHMAN, EnrollmentApplication.StudentType.TRANSFEREE}:
        required_fields["last_school_attended"] = "Last school attended"
    for attr, label in required_fields.items():
        if not getattr(app, attr):
            missing.append(label)

    uploaded = set(app.documents.exclude(review_status=EnrollmentDocument.Review.REJECTED).values_list("doc_type", flat=True))
    labels = dict(EnrollmentDocument.DocType.choices)
    for doc in REQUIRED_DOCUMENTS.get(app.student_type, []):
        if doc not in uploaded:
            missing.append(f"Upload: {labels[doc]}")

    if not app.items.exists():
        missing.append("Select at least one subject/section")
    return missing


def set_sections(app: EnrollmentApplication, section_ids: list[int]) -> None:
    if not app.is_editable:
        raise EnrollmentError("Subjects can only be changed while the application is a draft or needs revision.")
    section_ids = list(dict.fromkeys(section_ids))
    sections = list(Section.objects.select_related("subject").filter(pk__in=section_ids))
    errors: list[str] = []
    if len(sections) != len(section_ids):
        errors.append("One or more sections do not exist.")
    subject_ids = [s.subject_id for s in sections]
    if len(subject_ids) != len(set(subject_ids)):
        errors.append("You selected the same subject more than once.")
    for s in sections:
        if s.term_id != app.term_id:
            errors.append(f"{s} is not offered this term.")
        if s.subject.program_id != app.program_id:
            errors.append(f"{s} is not part of your program.")
    total_units = sum((s.subject.units for s in sections), Decimal("0"))
    if total_units > app.term.max_units:
        errors.append(f"Total units ({total_units}) exceed the maximum load of {app.term.max_units}.")
    if errors:
        raise EnrollmentError(errors)

    with transaction.atomic():
        app.items.all().delete()
        app.items.bulk_create([app.items.model(application=app, section=s) for s in sections])


def _log(app: EnrollmentApplication, old: str, new: str, actor: User, note: str = "") -> None:
    StatusLog.objects.create(application=app, from_status=old, to_status=new, actor=actor, note=note)


def submit(app: EnrollmentApplication, actor: User) -> EnrollmentApplication:
    if S.SUBMITTED not in STUDENT_TRANSITIONS.get(app.status, set()):
        raise EnrollmentError(f"An application that is '{app.get_status_display()}' cannot be submitted.")
    if not app.term.is_enrollment_open:
        raise EnrollmentError("Enrollment for this term is closed.")
    missing = missing_requirements(app)
    if missing:
        raise EnrollmentError([f"Missing: {m}" for m in missing])

    with transaction.atomic():
        # Lock the chosen sections so two students can't take the last seat at the same time.
        section_ids = list(app.items.values_list("section_id", flat=True))
        list(Section.objects.select_for_update().filter(pk__in=section_ids))
        full = [
            str(s)
            for s in sections_with_seats(Section.objects.filter(pk__in=section_ids))
            if s.seats_taken >= s.capacity
        ]
        if full:
            raise EnrollmentError([f"Section {name} is already full. Please choose another section." for name in full])
        old = app.status
        app.status = S.SUBMITTED
        app.submitted_at = timezone.now()
        app.save(update_fields=["status", "submitted_at", "updated_at"])
        _log(app, old, app.status, actor, "Submitted by student")
    return app


def cancel(app: EnrollmentApplication, actor: User) -> EnrollmentApplication:
    if S.CANCELLED not in STUDENT_TRANSITIONS.get(app.status, set()):
        raise EnrollmentError(f"An application that is '{app.get_status_display()}' cannot be cancelled online.")
    old = app.status
    app.status = S.CANCELLED
    app.save(update_fields=["status", "updated_at"])
    _log(app, old, app.status, actor, "Cancelled by student")
    return app


def next_student_number(app: EnrollmentApplication) -> str:
    prefix = f"{app.campus.code}-{timezone.now():%y}-"
    last = (
        User.objects.filter(student_number__startswith=prefix).order_by("-student_number").values_list("student_number", flat=True).first()
    )
    seq = int(last.rsplit("-", 1)[-1]) + 1 if last else 1
    return f"{prefix}{seq:05d}"


def registrar_transition(app: EnrollmentApplication, new_status: str, actor: User, remarks: str = "") -> EnrollmentApplication:
    allowed = REGISTRAR_TRANSITIONS.get(app.status, set())
    if new_status not in allowed:
        raise EnrollmentError(
            f"Cannot move from '{app.get_status_display()}' to '{S(new_status).label if new_status in S.values else new_status}'."
        )
    if new_status in REMARKS_REQUIRED and not remarks.strip():
        raise EnrollmentError("Please give the student a reason (remarks) for this decision.")

    with transaction.atomic():
        old = app.status
        app.status = new_status
        app.remarks = remarks or app.remarks
        app.reviewed_by = actor
        app.reviewed_at = timezone.now()
        app.save()
        if new_status == S.ENROLLED:
            student = app.student
            if not student.student_number:
                student.student_number = next_student_number(app)
            student.role = User.Role.STUDENT
            student.save(update_fields=["student_number", "role"])
        _log(app, old, new_status, actor, remarks)
    return app


@dataclass
class Assessment:
    total_units: Decimal
    tuition: Decimal
    fees: list[dict] = field(default_factory=list)
    subsidy: Decimal = Decimal("0")
    total_due: Decimal = Decimal("0")
    free_tuition_applied: bool = False

    def as_dict(self) -> dict:
        return {
            "total_units": str(self.total_units),
            "tuition": str(self.tuition),
            "fees": self.fees,
            "subsidy": str(self.subsidy),
            "total_due": str(self.total_due),
            "free_tuition_applied": self.free_tuition_applied,
        }


def assess(app: EnrollmentApplication) -> Assessment:
    term = app.term
    units = sum((i.section.subject.units for i in app.items.select_related("section__subject")), Decimal("0"))
    tuition = (units * term.tuition_per_unit).quantize(Decimal("0.01"))
    is_undergrad = app.program.level == Program.Level.UNDERGRADUATE
    level = "undergraduate" if is_undergrad else "graduate"
    free = term.free_tuition_undergrad and is_undergrad

    fees, fee_total, covered = [], Decimal("0"), Decimal("0")
    for fee in term.fees.filter(applies_to__in=["all", level]):
        fees.append({"name": fee.name, "amount": str(fee.amount), "covered": bool(free and fee.covered_by_free_tuition)})
        fee_total += fee.amount
        if free and fee.covered_by_free_tuition:
            covered += fee.amount

    subsidy = (tuition + covered) if free else Decimal("0")
    total = tuition + fee_total - subsidy
    return Assessment(units, tuition, fees, subsidy, total.quantize(Decimal("0.01")), free)
