from django.contrib import admin, messages

from . import services
from .models import AcademicTerm, EnrollmentApplication, EnrollmentDocument, EnrollmentItem, Section, StatusLog, Subject, TermFee


class TermFeeInline(admin.TabularInline):
    model = TermFee
    extra = 0


@admin.register(AcademicTerm)
class AcademicTermAdmin(admin.ModelAdmin):
    list_display = ["__str__", "enrollment_opens", "enrollment_closes", "is_active", "tuition_per_unit"]
    list_editable = ["is_active"]
    inlines = [TermFeeInline]


@admin.register(Subject)
class SubjectAdmin(admin.ModelAdmin):
    list_display = ["code", "title", "program", "units", "year_level", "semester"]
    list_filter = ["program__college", "program", "year_level", "semester"]
    search_fields = ["code", "title"]


@admin.register(Section)
class SectionAdmin(admin.ModelAdmin):
    list_display = ["__str__", "term", "schedule", "room", "instructor", "capacity"]
    list_filter = ["term", "subject__program"]
    search_fields = ["code", "subject__code", "subject__title", "instructor"]
    autocomplete_fields = ["subject"]


class ItemInline(admin.TabularInline):
    model = EnrollmentItem
    extra = 0
    autocomplete_fields = ["section"]


class DocumentInline(admin.TabularInline):
    model = EnrollmentDocument
    extra = 0
    fields = ["doc_type", "file", "review_status", "review_note"]


class LogInline(admin.TabularInline):
    model = StatusLog
    extra = 0
    readonly_fields = ["from_status", "to_status", "actor", "note", "created_at"]
    can_delete = False


def _bulk(status_value):
    def action(modeladmin, request, queryset):
        done, failed = 0, 0
        for app in queryset:
            try:
                services.registrar_transition(app, status_value, request.user, "Bulk action from admin")
                done += 1
            except services.EnrollmentError:
                failed += 1
        modeladmin.message_user(request, f"{done} updated, {failed} skipped (invalid transition).", messages.INFO)

    action.short_description = f"Move selected to: {EnrollmentApplication.Status(status_value).label}"
    action.__name__ = f"move_to_{status_value}"
    return action


@admin.register(EnrollmentApplication)
class EnrollmentApplicationAdmin(admin.ModelAdmin):
    list_display = ["reference_no", "student", "program", "campus", "student_type", "status", "submitted_at"]
    list_filter = ["status", "term", "campus", "program__college", "student_type"]
    search_fields = ["reference_no", "student__email", "student__last_name"]
    readonly_fields = ["reference_no", "submitted_at", "reviewed_at", "reviewed_by"]
    inlines = [ItemInline, DocumentInline, LogInline]
    actions = [_bulk(EnrollmentApplication.Status.UNDER_REVIEW), _bulk(EnrollmentApplication.Status.FOR_PAYMENT), _bulk(EnrollmentApplication.Status.ENROLLED)]
