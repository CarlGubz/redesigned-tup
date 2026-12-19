from django.contrib import admin

from .models import ChatMessage, ChatSession


class MessageInline(admin.TabularInline):
    model = ChatMessage
    extra = 0
    readonly_fields = ["role", "content", "sources", "provider", "latency_ms", "helpful", "created_at"]
    can_delete = False


@admin.register(ChatSession)
class ChatSessionAdmin(admin.ModelAdmin):
    list_display = ["id", "user", "created_at", "last_active"]
    readonly_fields = ["id", "user", "created_at", "last_active"]
    inlines = [MessageInline]


@admin.register(ChatMessage)
class ChatMessageAdmin(admin.ModelAdmin):
    """Review unhelpful answers to find FAQs worth adding."""

    list_display = ["created_at", "role", "short", "provider", "helpful"]
    list_filter = ["role", "helpful", "provider"]
    search_fields = ["content"]

    @admin.display(description="Message")
    def short(self, obj):
        return obj.content[:90]
