from rest_framework import serializers

from .models import FAQ, Campus, College, Concern, Event, Office, Opportunity, Post, Program


class CampusSerializer(serializers.ModelSerializer):
    class Meta:
        model = Campus
        fields = ["id", "slug", "name", "code", "address", "email", "phone", "website", "description", "image_url", "is_main"]


class ProgramSerializer(serializers.ModelSerializer):
    college_acronym = serializers.CharField(source="college.acronym", read_only=True)
    college_name = serializers.CharField(source="college.name", read_only=True)

    class Meta:
        model = Program
        fields = [
            "id", "slug", "code", "name", "level", "duration_years", "description",
            "is_open_for_enrollment", "college", "college_acronym", "college_name",
        ]


class CollegeSerializer(serializers.ModelSerializer):
    program_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = College
        fields = ["id", "slug", "name", "acronym", "description", "dean", "email", "accent_color", "campus", "program_count"]


class CollegeDetailSerializer(CollegeSerializer):
    programs = ProgramSerializer(many=True, read_only=True)

    class Meta(CollegeSerializer.Meta):
        fields = CollegeSerializer.Meta.fields + ["programs"]


class PostListSerializer(serializers.ModelSerializer):
    cover = serializers.SerializerMethodField()
    campus_name = serializers.CharField(source="campus.name", read_only=True, default=None)
    category_label = serializers.CharField(source="get_category_display", read_only=True)

    class Meta:
        model = Post
        fields = [
            "id", "slug", "title", "category", "category_label", "excerpt", "cover",
            "campus_name", "tags", "is_featured", "is_pinned", "published_at",
        ]

    def get_cover(self, obj: Post) -> str | None:
        if obj.cover_image:
            request = self.context.get("request")
            url = obj.cover_image.url
            return request.build_absolute_uri(url) if request else url
        return obj.cover_url or None


class PostDetailSerializer(PostListSerializer):
    author_name = serializers.SerializerMethodField()

    class Meta(PostListSerializer.Meta):
        fields = PostListSerializer.Meta.fields + ["body", "author_name", "updated_at"]

    def get_author_name(self, obj: Post) -> str | None:
        return str(obj.author) if obj.author else "TUP Public Information Office"


class EventSerializer(serializers.ModelSerializer):
    kind_label = serializers.CharField(source="get_kind_display", read_only=True)
    campus_name = serializers.CharField(source="campus.name", read_only=True, default=None)

    class Meta:
        model = Event
        fields = ["id", "slug", "title", "kind", "kind_label", "description", "starts_on", "ends_on", "location", "campus_name"]


class FAQSerializer(serializers.ModelSerializer):
    category_label = serializers.CharField(source="get_category_display", read_only=True)

    class Meta:
        model = FAQ
        fields = ["id", "question", "answer", "category", "category_label", "order"]


class OfficeSerializer(serializers.ModelSerializer):
    group_label = serializers.CharField(source="get_group_display", read_only=True)

    class Meta:
        model = Office
        fields = ["id", "slug", "name", "group", "group_label", "description", "email", "phone", "location", "handles_concerns"]


class OpportunitySerializer(serializers.ModelSerializer):
    class Meta:
        model = Opportunity
        fields = ["id", "kind", "title", "mode", "description", "posted_on", "deadline", "document_url"]


class ConcernSerializer(serializers.ModelSerializer):
    office_name = serializers.CharField(source="office.name", read_only=True, default=None)

    class Meta:
        model = Concern
        fields = ["id", "reference_no", "name", "email", "subject", "message", "office", "office_name", "status", "created_at"]
        read_only_fields = ["id", "reference_no", "status", "created_at"]

    def validate_office(self, office):
        if office and not office.handles_concerns:
            raise serializers.ValidationError("This office does not accept concerns online.")
        return office
