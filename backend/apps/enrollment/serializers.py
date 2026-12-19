from rest_framework import serializers

from apps.accounts.serializers import UserSerializer
from apps.content.models import Campus, Program

from .models import (
    REQUIRED_DOCUMENTS,
    AcademicTerm,
    EnrollmentApplication,
    EnrollmentDocument,
    Section,
    StatusLog,
    TermFee,
)
from .services import assess, missing_requirements


class TermFeeSerializer(serializers.ModelSerializer):
    class Meta:
        model = TermFee
        fields = ["name", "amount", "applies_to", "covered_by_free_tuition"]


class AcademicTermSerializer(serializers.ModelSerializer):
    label = serializers.CharField(source="__str__", read_only=True)
    is_enrollment_open = serializers.BooleanField(read_only=True)
    fees = TermFeeSerializer(many=True, read_only=True)

    class Meta:
        model = AcademicTerm
        fields = [
            "id", "label", "school_year", "semester", "enrollment_opens", "enrollment_closes",
            "classes_start", "is_active", "is_enrollment_open", "max_units", "tuition_per_unit",
            "free_tuition_undergrad", "fees",
        ]


class SectionSerializer(serializers.ModelSerializer):
    subject_code = serializers.CharField(source="subject.code")
    subject_title = serializers.CharField(source="subject.title")
    units = serializers.DecimalField(source="subject.units", max_digits=3, decimal_places=1)
    year_level = serializers.IntegerField(source="subject.year_level")
    seats_taken = serializers.IntegerField(read_only=True, default=0)
    seats_left = serializers.SerializerMethodField()

    class Meta:
        model = Section
        fields = [
            "id", "code", "subject_code", "subject_title", "units", "year_level",
            "schedule", "room", "instructor", "capacity", "seats_taken", "seats_left",
        ]

    def get_seats_left(self, obj) -> int:
        return max(obj.capacity - getattr(obj, "seats_taken", 0), 0)


class DocumentSerializer(serializers.ModelSerializer):
    doc_type_label = serializers.CharField(source="get_doc_type_display", read_only=True)
    url = serializers.SerializerMethodField()

    class Meta:
        model = EnrollmentDocument
        fields = ["id", "doc_type", "doc_type_label", "file", "url", "original_name", "review_status", "review_note", "uploaded_at"]
        read_only_fields = ["id", "url", "original_name", "review_status", "review_note", "uploaded_at"]
        extra_kwargs = {"file": {"write_only": True}}

    def get_url(self, obj) -> str:
        request = self.context.get("request")
        return request.build_absolute_uri(obj.file.url) if request else obj.file.url


class StatusLogSerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(source="actor.__str__", read_only=True, default=None)

    class Meta:
        model = StatusLog
        fields = ["from_status", "to_status", "actor_name", "note", "created_at"]


class ApplicationSerializer(serializers.ModelSerializer):
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    student_type_label = serializers.CharField(source="get_student_type_display", read_only=True)
    term = serializers.PrimaryKeyRelatedField(queryset=AcademicTerm.objects.all(), required=False)
    term_label = serializers.CharField(source="term.__str__", read_only=True)
    program = serializers.PrimaryKeyRelatedField(queryset=Program.objects.filter(is_open_for_enrollment=True))
    program_name = serializers.CharField(source="program.name", read_only=True)
    program_code = serializers.CharField(source="program.code", read_only=True)
    campus = serializers.PrimaryKeyRelatedField(queryset=Campus.objects.all())
    campus_name = serializers.CharField(source="campus.name", read_only=True)
    student = UserSerializer(read_only=True)
    selected_sections = serializers.SerializerMethodField()
    documents = DocumentSerializer(many=True, read_only=True)
    logs = StatusLogSerializer(many=True, read_only=True)
    required_documents = serializers.SerializerMethodField()
    missing_requirements = serializers.SerializerMethodField()
    assessment = serializers.SerializerMethodField()
    is_editable = serializers.BooleanField(read_only=True)

    class Meta:
        model = EnrollmentApplication
        fields = [
            "id", "reference_no", "status", "status_label", "is_editable", "remarks",
            "term", "term_label", "program", "program_name", "program_code", "campus", "campus_name",
            "student_type", "student_type_label", "year_level",
            "middle_name", "birth_date", "sex", "address", "contact_number",
            "guardian_name", "guardian_contact", "last_school_attended", "lrn",
            "student", "selected_sections", "documents", "required_documents",
            "missing_requirements", "assessment", "logs",
            "submitted_at", "reviewed_at", "created_at", "updated_at",
        ]
        read_only_fields = ["reference_no", "status", "remarks", "submitted_at", "reviewed_at"]

    def get_selected_sections(self, obj):
        from .services import sections_with_seats

        qs = sections_with_seats(Section.objects.filter(items__application=obj))
        return SectionSerializer(qs, many=True).data

    def get_required_documents(self, obj) -> list[dict]:
        labels = dict(EnrollmentDocument.DocType.choices)
        return [{"doc_type": d, "label": labels[d]} for d in REQUIRED_DOCUMENTS.get(obj.student_type, [])]

    def get_missing_requirements(self, obj) -> list[str]:
        return missing_requirements(obj) if obj.is_editable else []

    def get_assessment(self, obj) -> dict:
        return assess(obj).as_dict()

    def validate(self, attrs):
        instance = self.instance
        if instance and not instance.is_editable:
            raise serializers.ValidationError("This application can no longer be edited.")
        if instance is None:
            term = attrs.get("term") or AcademicTerm.objects.filter(is_active=True).first()
            if term is None:
                raise serializers.ValidationError({"term": "There is no active enrollment term."})
            if not term.is_enrollment_open:
                raise serializers.ValidationError({"term": "Enrollment for this term is closed."})
            attrs["term"] = term
            user = self.context["request"].user
            if EnrollmentApplication.objects.filter(student=user, term=term).exists():
                raise serializers.ValidationError("You already have an application for this term.")
        elif "term" in attrs and attrs["term"] != instance.term:
            raise serializers.ValidationError({"term": "The term cannot be changed. Cancel and start a new application."})
        if instance and "program" in attrs and attrs["program"] != instance.program:
            # Changing program invalidates chosen sections.
            instance.items.all().delete()
        return attrs


class ApplicationListSerializer(serializers.ModelSerializer):
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    term_label = serializers.CharField(source="term.__str__", read_only=True)
    program_code = serializers.CharField(source="program.code", read_only=True)
    campus_name = serializers.CharField(source="campus.name", read_only=True)
    student_name = serializers.CharField(source="student.__str__", read_only=True)
    student_email = serializers.CharField(source="student.email", read_only=True)

    class Meta:
        model = EnrollmentApplication
        fields = [
            "id", "reference_no", "status", "status_label", "term_label", "program_code",
            "campus_name", "student_type", "year_level", "student_name", "student_email",
            "submitted_at", "updated_at",
        ]


class SetSectionsSerializer(serializers.Serializer):
    section_ids = serializers.ListField(child=serializers.IntegerField(), allow_empty=True, max_length=20)


class TransitionSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=EnrollmentApplication.Status.choices)
    remarks = serializers.CharField(required=False, allow_blank=True, max_length=2000)


class DocumentReviewSerializer(serializers.Serializer):
    review_status = serializers.ChoiceField(choices=EnrollmentDocument.Review.choices)
    review_note = serializers.CharField(required=False, allow_blank=True, max_length=255)
