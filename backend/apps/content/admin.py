from django.contrib import admin

from .models import FAQ, Campus, College, Concern, Event, Office, Opportunity, Post, Program


@admin.register(Campus)
class CampusAdmin(admin.ModelAdmin):
    list_display = ["name", "code", "email", "is_main"]
    prepopulated_fields = {"slug": ("name",)}


class ProgramInline(admin.TabularInline):
    model = Program
    extra = 0
    fields = ["code", "name", "level", "duration_years", "is_open_for_enrollment"]


@admin.register(College)
class CollegeAdmin(admin.ModelAdmin):
    list_display = ["acronym", "name", "dean", "order"]
    list_editable = ["order"]
    prepopulated_fields = {"slug": ("name",)}
    inlines = [ProgramInline]


@admin.register(Program)
class ProgramAdmin(admin.ModelAdmin):
    list_display = ["code", "name", "college", "level", "is_open_for_enrollment"]
    list_filter = ["level", "college", "is_open_for_enrollment"]
    search_fields = ["code", "name"]
    prepopulated_fields = {"slug": ("name",)}


@admin.register(Post)
class PostAdmin(admin.ModelAdmin):
    list_display = ["title", "category", "campus", "is_published", "is_featured", "is_pinned", "published_at"]
    list_filter = ["category", "is_published", "is_featured", "campus"]
    list_editable = ["is_published", "is_featured", "is_pinned"]
    search_fields = ["title", "body"]
    prepopulated_fields = {"slug": ("title",)}
    date_hierarchy = "published_at"
    autocomplete_fields = ["author"]

    def save_model(self, request, obj, form, change):
        if not obj.author_id:
            obj.author = request.user
        super().save_model(request, obj, form, change)


@admin.register(Event)
class EventAdmin(admin.ModelAdmin):
    list_display = ["title", "kind", "starts_on", "ends_on", "campus"]
    list_filter = ["kind", "campus"]
    prepopulated_fields = {"slug": ("title",)}


@admin.register(FAQ)
class FAQAdmin(admin.ModelAdmin):
    list_display = ["question", "category", "order", "is_active"]
    list_filter = ["category", "is_active"]
    list_editable = ["order", "is_active"]
    search_fields = ["question", "answer"]


@admin.register(Office)
class OfficeAdmin(admin.ModelAdmin):
    list_display = ["name", "group", "email", "handles_concerns"]
    list_filter = ["group"]
    prepopulated_fields = {"slug": ("name",)}


@admin.register(Opportunity)
class OpportunityAdmin(admin.ModelAdmin):
    list_display = ["title", "kind", "mode", "posted_on", "deadline", "is_active"]
    list_filter = ["kind", "is_active"]


@admin.register(Concern)
class ConcernAdmin(admin.ModelAdmin):
    list_display = ["reference_no", "subject", "office", "status", "created_at"]
    list_filter = ["status", "office"]
    search_fields = ["reference_no", "subject", "email", "name"]
    readonly_fields = ["reference_no", "name", "email", "subject", "message", "submitted_by", "created_at"]
