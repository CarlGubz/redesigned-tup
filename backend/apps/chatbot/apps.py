from django.apps import AppConfig


class ChatbotConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.chatbot"
    verbose_name = "AI help desk"

    def ready(self) -> None:
        # Refresh the chatbot's knowledge as soon as editors change content in admin.
        from django.db.models.signals import post_delete, post_save

        from apps.content.models import FAQ, Campus, Event, Office, Post, Program
        from apps.enrollment.models import AcademicTerm

        from .services.retrieval import invalidate

        def _invalidate(**_kwargs):
            invalidate()

        for model in (FAQ, Post, Program, Office, Campus, Event, AcademicTerm):
            post_save.connect(_invalidate, sender=model, dispatch_uid=f"chatbot-kb-save-{model.__name__}")
            post_delete.connect(_invalidate, sender=model, dispatch_uid=f"chatbot-kb-del-{model.__name__}")
