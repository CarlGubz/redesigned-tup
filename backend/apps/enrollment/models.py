"""
Online enrollment.

Flow (see services.TRANSITIONS for the full state machine):

    draft ──submit──▶ submitted ──▶ under_review ──▶ for_payment ──▶ enrolled
                          │               │    └────────────────────▶ enrolled (free tuition, nothing to pay)
                          │               └──▶ for_revision ──resubmit──▶ submitted
                          └──▶ rejected
    draft / submitted / for_revision ──cancel──▶ cancelled
"""
import secrets
from decimal import Decimal

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.utils import timezone

from apps.content.models import Campus, Program


class AcademicTerm(models.Model):
    class Semester(models.TextChoices):
        FIRST = "1st", "First semester"
        SECOND = "2nd", "Second semester"
        SUMMER = "summer", "Summer"

    school_year = models.CharField(max_length=9, help_text="e.g. 2026-2027")
    semester = models.CharField(max_length=10, choices=Semester.choices)
    enrollment_opens = models.DateField()
    enrollment_closes = models.DateField()
    classes_start = models.DateField(null=True, blank=True)
    is_active = models.BooleanField(default=False, help_text="Only one term can be active at a time")
    max_units = models.DecimalField(max_digits=4, decimal_places=1, default=Decimal("30"))
    tuition_per_unit = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("0"))
    free_tuition_undergrad = models.BooleanField(
        default=True, help_text="Apply RA 10931 (Free Higher Education) subsidy to undergraduate programs"
    )

    class Meta:
        ordering = ["-school_year", "-semester"]
        unique_together = [("school_year", "semester")]

    def __str__(self) -> str:
        return f"SY {self.school_year} — {self.get_semester_display()}"

    @property
    def is_enrollment_open(self) -> bool:
        today = timezone.localdate()
        return self.is_active and self.enrollment_opens <= today <= self.enrollment_closes

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        if self.is_active:
            AcademicTerm.objects.exclude(pk=self.pk).filter(is_active=True).update(is_active=False)


class TermFee(models.Model):
    class AppliesTo(models.TextChoices):
        ALL = "all", "All students"
        UNDERGRADUATE = "undergraduate", "Undergraduate only"
        GRADUATE = "graduate", "Graduate only"

    term = models.ForeignKey(AcademicTerm, on_delete=models.CASCADE, related_name="fees")
    name = models.CharField(max_length=120)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    applies_to = models.CharField(max_length=20, choices=AppliesTo.choices, default=AppliesTo.ALL)
    covered_by_free_tuition = models.BooleanField(default=True, help_text="Waived under RA 10931 for qualified students")

    def __str__(self) -> str:
        return f"{self.name} ({self.amount})"


class Subject(models.Model):
    program = models.ForeignKey(Program, on_delete=models.CASCADE, related_name="subjects")
    code = models.CharField(max_length=24)
    title = models.CharField(max_length=200)
    units = models.DecimalField(max_digits=3, decimal_places=1)
    year_level = models.PositiveSmallIntegerField(default=1)
    semester = models.CharField(max_length=10, choices=AcademicTerm.Semester.choices, default=AcademicTerm.Semester.FIRST)

    class Meta:
        ordering = ["program", "year_level", "code"]
        unique_together = [("program", "code")]

    def __str__(self) -> str:
        return f"{self.code} — {self.title}"


class Section(models.Model):
    term = models.ForeignKey(AcademicTerm, on_delete=models.CASCADE, related_name="sections")
    subject = models.ForeignKey(Subject, on_delete=models.CASCADE, related_name="sections")
    code = models.CharField(max_length=24, help_text="Block/section, e.g. BSCS-1A")
    schedule = models.CharField(max_length=120, blank=True, help_text="e.g. MW 08:00-09:30")
    room = models.CharField(max_length=60, blank=True)
    instructor = models.CharField(max_length=120, blank=True)
    capacity = models.PositiveSmallIntegerField(default=40)

    class Meta:
        ordering = ["subject__code", "code"]
        unique_together = [("term", "subject", "code")]

    def __str__(self) -> str:
        return f"{self.subject.code} {self.code}"


class EnrollmentApplication(models.Model):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        SUBMITTED = "submitted", "Submitted"
        UNDER_REVIEW = "under_review", "Under review"
        FOR_REVISION = "for_revision", "Needs revision"
        FOR_PAYMENT = "for_payment", "For payment / assessment"
        ENROLLED = "enrolled", "Officially enrolled"
        REJECTED = "rejected", "Rejected"
        CANCELLED = "cancelled", "Cancelled"

    # Statuses that hold a seat in the selected sections
    SEAT_HOLDING = [Status.SUBMITTED, Status.UNDER_REVIEW, Status.FOR_REVISION, Status.FOR_PAYMENT, Status.ENROLLED]
    EDITABLE = [Status.DRAFT, Status.FOR_REVISION]

    class StudentType(models.TextChoices):
        FRESHMAN = "freshman", "New student (freshman)"
        CONTINUING = "continuing", "Continuing student"
        TRANSFEREE = "transferee", "Transferee"
        RETURNEE = "returnee", "Returnee / shiftee"
        GRADUATE = "graduate", "Graduate school"

    class Sex(models.TextChoices):
        FEMALE = "female", "Female"
        MALE = "male", "Male"

    reference_no = models.CharField(max_length=24, unique=True, editable=False)
    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="enrollments")
    term = models.ForeignKey(AcademicTerm, on_delete=models.PROTECT, related_name="applications")
    program = models.ForeignKey(Program, on_delete=models.PROTECT, related_name="applications")
    campus = models.ForeignKey(Campus, on_delete=models.PROTECT, related_name="applications")
    student_type = models.CharField(max_length=20, choices=StudentType.choices)
    year_level = models.PositiveSmallIntegerField(default=1)

    # Personal information
    middle_name = models.CharField(max_length=80, blank=True)
    birth_date = models.DateField(null=True, blank=True)
    sex = models.CharField(max_length=10, choices=Sex.choices, blank=True)
    address = models.CharField(max_length=255, blank=True)
    contact_number = models.CharField(max_length=32, blank=True)
    guardian_name = models.CharField(max_length=120, blank=True)
    guardian_contact = models.CharField(max_length=32, blank=True)
    last_school_attended = models.CharField(max_length=200, blank=True)
    lrn = models.CharField("Learner reference number", max_length=20, blank=True)

    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT, db_index=True)
    remarks = models.TextField(blank=True, help_text="Message from the registrar shown to the student")
    sections = models.ManyToManyField(Section, through="EnrollmentItem", related_name="applications", blank=True)

    submitted_at = models.DateTimeField(null=True, blank=True)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="reviewed_enrollments"
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [models.UniqueConstraint(fields=["student", "term"], name="one_application_per_term")]

    def __str__(self) -> str:
        return f"{self.reference_no} — {self.student}"

    def save(self, *args, **kwargs):
        if not self.reference_no:
            self.reference_no = f"ENR-{timezone.now():%y}-{secrets.token_hex(4).upper()}"
        super().save(*args, **kwargs)

    @property
    def is_editable(self) -> bool:
        return self.status in self.EDITABLE


class EnrollmentItem(models.Model):
    application = models.ForeignKey(EnrollmentApplication, on_delete=models.CASCADE, related_name="items")
    section = models.ForeignKey(Section, on_delete=models.PROTECT, related_name="items")

    class Meta:
        unique_together = [("application", "section")]


def document_upload_path(instance: "EnrollmentDocument", filename: str) -> str:
    ext = filename.rsplit(".", 1)[-1].lower()
    return f"enrollment/{instance.application.reference_no}/{instance.doc_type}-{secrets.token_hex(4)}.{ext}"


ALLOWED_DOC_EXTENSIONS = {"pdf", "jpg", "jpeg", "png"}


def validate_document(file) -> None:
    ext = file.name.rsplit(".", 1)[-1].lower() if "." in file.name else ""
    if ext not in ALLOWED_DOC_EXTENSIONS:
        raise ValidationError(f"Unsupported file type .{ext}. Allowed: {', '.join(sorted(ALLOWED_DOC_EXTENSIONS))}.")
    if file.size > settings.MAX_UPLOAD_MB * 1024 * 1024:
        raise ValidationError(f"File is larger than {settings.MAX_UPLOAD_MB} MB.")


class EnrollmentDocument(models.Model):
    class DocType(models.TextChoices):
        REPORT_CARD = "report_card", "Form 138 / Report card"
        BIRTH_CERT = "birth_certificate", "PSA birth certificate"
        GOOD_MORAL = "good_moral", "Certificate of good moral character"
        TOR = "tor", "Transcript of records"
        HONORABLE_DISMISSAL = "honorable_dismissal", "Honorable dismissal"
        ID_PHOTO = "id_photo", "2x2 ID photo"
        ADMISSION_SLIP = "admission_slip", "Admission test result / notice of admission"
        OTHER = "other", "Other"

    class Review(models.TextChoices):
        PENDING = "pending", "Pending"
        VERIFIED = "verified", "Verified"
        REJECTED = "rejected", "Rejected"

    application = models.ForeignKey(EnrollmentApplication, on_delete=models.CASCADE, related_name="documents")
    doc_type = models.CharField(max_length=30, choices=DocType.choices)
    file = models.FileField(upload_to=document_upload_path, validators=[validate_document])
    original_name = models.CharField(max_length=255, blank=True)
    review_status = models.CharField(max_length=10, choices=Review.choices, default=Review.PENDING)
    review_note = models.CharField(max_length=255, blank=True)
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["doc_type", "-uploaded_at"]


# Documents each student type must upload before submitting
REQUIRED_DOCUMENTS: dict[str, list[str]] = {
    EnrollmentApplication.StudentType.FRESHMAN: [
        EnrollmentDocument.DocType.ADMISSION_SLIP,
        EnrollmentDocument.DocType.REPORT_CARD,
        EnrollmentDocument.DocType.BIRTH_CERT,
        EnrollmentDocument.DocType.GOOD_MORAL,
        EnrollmentDocument.DocType.ID_PHOTO,
    ],
    EnrollmentApplication.StudentType.TRANSFEREE: [
        EnrollmentDocument.DocType.TOR,
        EnrollmentDocument.DocType.HONORABLE_DISMISSAL,
        EnrollmentDocument.DocType.BIRTH_CERT,
        EnrollmentDocument.DocType.GOOD_MORAL,
        EnrollmentDocument.DocType.ID_PHOTO,
    ],
    EnrollmentApplication.StudentType.GRADUATE: [
        EnrollmentDocument.DocType.TOR,
        EnrollmentDocument.DocType.BIRTH_CERT,
        EnrollmentDocument.DocType.ID_PHOTO,
    ],
    EnrollmentApplication.StudentType.RETURNEE: [EnrollmentDocument.DocType.ID_PHOTO],
    EnrollmentApplication.StudentType.CONTINUING: [],
}


class StatusLog(models.Model):
    application = models.ForeignKey(EnrollmentApplication, on_delete=models.CASCADE, related_name="logs")
    from_status = models.CharField(max_length=20, blank=True)
    to_status = models.CharField(max_length=20)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True)
    note = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]
