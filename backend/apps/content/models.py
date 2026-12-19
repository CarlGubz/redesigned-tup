"""
University-wide content: campuses, colleges, programs, news & advisories,
events/academic calendar, FAQs, offices, bid/career opportunities and the
"concerns" help-desk inbox.
"""
from django.conf import settings
from django.db import models
from django.utils import timezone
from django.utils.text import slugify


class TimeStampedModel(models.Model):
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class SluggedModel(TimeStampedModel):
    slug = models.SlugField(max_length=220, unique=True, blank=True)
    slug_source = "name"

    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(getattr(self, self.slug_source))[:200] or "item"
            slug, i = base, 2
            while type(self).objects.filter(slug=slug).exclude(pk=self.pk).exists():
                slug = f"{base}-{i}"
                i += 1
            self.slug = slug
        super().save(*args, **kwargs)


class Campus(SluggedModel):
    name = models.CharField(max_length=120)
    code = models.CharField(max_length=16, unique=True)
    address = models.CharField(max_length=255, blank=True)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=64, blank=True)
    website = models.URLField(blank=True)
    description = models.TextField(blank=True)
    image_url = models.URLField(blank=True)
    is_main = models.BooleanField(default=False)

    class Meta:
        ordering = ["-is_main", "name"]
        verbose_name_plural = "campuses"

    def __str__(self) -> str:
        return self.name


class College(SluggedModel):
    name = models.CharField(max_length=160)
    acronym = models.CharField(max_length=16, unique=True)
    description = models.TextField(blank=True)
    dean = models.CharField(max_length=120, blank=True)
    email = models.EmailField(blank=True)
    campus = models.ForeignKey(Campus, on_delete=models.SET_NULL, null=True, blank=True, related_name="colleges")
    accent_color = models.CharField(max_length=9, default="#7A0019", help_text="Hex color used on college cards")
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["order", "name"]

    def __str__(self) -> str:
        return f"{self.acronym} — {self.name}"


class Program(SluggedModel):
    class Level(models.TextChoices):
        UNDERGRADUATE = "undergraduate", "Undergraduate"
        GRADUATE = "graduate", "Graduate"
        ETEEAP = "eteeap", "ETEEAP"

    college = models.ForeignKey(College, on_delete=models.CASCADE, related_name="programs")
    name = models.CharField(max_length=200)
    code = models.CharField(max_length=24, unique=True)
    level = models.CharField(max_length=20, choices=Level.choices, default=Level.UNDERGRADUATE)
    duration_years = models.PositiveSmallIntegerField(default=4)
    description = models.TextField(blank=True)
    is_open_for_enrollment = models.BooleanField(default=True)

    class Meta:
        ordering = ["college__order", "name"]

    def __str__(self) -> str:
        return f"{self.code} — {self.name}"


class Post(SluggedModel):
    """News, announcements, advisories and the President's column."""

    class Category(models.TextChoices):
        NEWS = "news", "News"
        ANNOUNCEMENT = "announcement", "Announcement"
        ADVISORY = "advisory", "Advisory"
        PRESIDENT = "president", "Ang Kwento ni Prez"

    slug_source = "title"

    title = models.CharField(max_length=220)
    category = models.CharField(max_length=20, choices=Category.choices, default=Category.NEWS, db_index=True)
    excerpt = models.CharField(max_length=320, blank=True)
    body = models.TextField(help_text="Markdown is supported.")
    cover_image = models.ImageField(upload_to="posts/%Y/%m/", blank=True)
    cover_url = models.URLField(blank=True, help_text="Used when no image is uploaded")
    campus = models.ForeignKey(Campus, on_delete=models.SET_NULL, null=True, blank=True, related_name="posts")
    college = models.ForeignKey(College, on_delete=models.SET_NULL, null=True, blank=True, related_name="posts")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    tags = models.CharField(max_length=200, blank=True, help_text="Comma-separated")
    is_published = models.BooleanField(default=True)
    is_featured = models.BooleanField(default=False, help_text="Shown in the homepage hero")
    is_pinned = models.BooleanField(default=False, help_text="Pinned to the top of advisories")
    published_at = models.DateTimeField(default=timezone.now, db_index=True)

    class Meta:
        ordering = ["-is_pinned", "-published_at"]

    def __str__(self) -> str:
        return self.title

    def save(self, *args, **kwargs):
        if not self.excerpt and self.body:
            self.excerpt = self.body.replace("#", "").strip()[:300]
        super().save(*args, **kwargs)


class Event(SluggedModel):
    class Kind(models.TextChoices):
        ACADEMIC = "academic", "Academic calendar"
        EVENT = "event", "Event"
        DEADLINE = "deadline", "Deadline"
        HOLIDAY = "holiday", "Holiday / no classes"

    slug_source = "title"

    title = models.CharField(max_length=200)
    kind = models.CharField(max_length=20, choices=Kind.choices, default=Kind.EVENT)
    description = models.TextField(blank=True)
    starts_on = models.DateField()
    ends_on = models.DateField(null=True, blank=True)
    location = models.CharField(max_length=200, blank=True)
    campus = models.ForeignKey(Campus, on_delete=models.SET_NULL, null=True, blank=True, related_name="events")

    class Meta:
        ordering = ["starts_on"]

    def __str__(self) -> str:
        return self.title


class FAQ(TimeStampedModel):
    class Category(models.TextChoices):
        ADMISSION = "admission", "Admission"
        ENROLLMENT = "enrollment", "Enrollment"
        TUITION = "tuition", "Tuition & fees"
        SCHOLARSHIP = "scholarship", "Scholarships"
        ACADEMICS = "academics", "Academics"
        STUDENT_LIFE = "student_life", "Student life"
        GENERAL = "general", "General"

    question = models.CharField(max_length=300)
    answer = models.TextField()
    category = models.CharField(max_length=20, choices=Category.choices, default=Category.GENERAL, db_index=True)
    order = models.PositiveSmallIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["category", "order", "id"]
        verbose_name = "FAQ"
        verbose_name_plural = "FAQs"

    def __str__(self) -> str:
        return self.question


class Office(SluggedModel):
    class Group(models.TextChoices):
        ADMINISTRATION = "administration", "Administration"
        CENTER = "center", "Centers"
        SUPPORT = "support", "Support services"

    name = models.CharField(max_length=160)
    group = models.CharField(max_length=20, choices=Group.choices, default=Group.SUPPORT)
    description = models.TextField(blank=True)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=64, blank=True)
    location = models.CharField(max_length=160, blank=True)
    handles_concerns = models.BooleanField(default=True, help_text="Can receive concerns from the help desk")

    class Meta:
        ordering = ["group", "name"]

    def __str__(self) -> str:
        return self.name


class Opportunity(TimeStampedModel):
    """Procurement bid opportunities and career postings."""

    class Kind(models.TextChoices):
        BID = "bid", "Bid opportunity"
        CAREER = "career", "Career"

    kind = models.CharField(max_length=10, choices=Kind.choices)
    title = models.CharField(max_length=240)
    mode = models.CharField(max_length=80, blank=True, help_text="e.g. Public Bidding, Small Value, Contract of Service")
    description = models.TextField(blank=True)
    posted_on = models.DateField(default=timezone.localdate)
    deadline = models.DateField(null=True, blank=True)
    document_url = models.URLField(blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["-posted_on"]
        verbose_name_plural = "opportunities"

    def __str__(self) -> str:
        return self.title


class Concern(TimeStampedModel):
    """A ticket submitted through the unified help desk / contact form."""

    class Status(models.TextChoices):
        NEW = "new", "New"
        IN_PROGRESS = "in_progress", "In progress"
        RESOLVED = "resolved", "Resolved"
        CLOSED = "closed", "Closed"

    reference_no = models.CharField(max_length=20, unique=True, editable=False)
    name = models.CharField(max_length=120)
    email = models.EmailField()
    subject = models.CharField(max_length=200)
    message = models.TextField(max_length=4000)
    office = models.ForeignKey(Office, on_delete=models.SET_NULL, null=True, blank=True, related_name="concerns")
    submitted_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.NEW, db_index=True)
    staff_notes = models.TextField(blank=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.reference_no} — {self.subject}"

    def save(self, *args, **kwargs):
        if not self.reference_no:
            import secrets

            self.reference_no = f"TUP-C-{timezone.now():%y%m}-{secrets.token_hex(3).upper()}"
        super().save(*args, **kwargs)
