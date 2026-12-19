from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.content.models import FAQ

from .models import ChatMessage, ChatSession
from .serializers import ChatFeedbackSerializer, ChatRequestSerializer
from .services import assistant, llm


class ChatView(APIView):
    """
    POST {"message": "...", "session_id": "<uuid|null>"}
    → {"session_id", "message_id", "reply", "sources": [{kind,title,url}], "provider"}
    """

    permission_classes = [permissions.AllowAny]
    throttle_scope = "chat"

    def post(self, request):
        ser = ChatRequestSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        user = request.user if request.user.is_authenticated else None

        session = None
        if ser.validated_data.get("session_id"):
            session = ChatSession.objects.filter(pk=ser.validated_data["session_id"]).first()
            # A signed-in user's session can't be continued by someone else
            if session and session.user_id and session.user_id != getattr(user, "id", None):
                session = None
        if session is None:
            session = ChatSession.objects.create(user=user)

        history = list(session.messages.order_by("-created_at").values("role", "content")[:12])[::-1]
        question = ser.validated_data["message"]
        ChatMessage.objects.create(session=session, role=ChatMessage.Role.USER, content=question)

        reply = assistant.answer(question, history)
        msg = ChatMessage.objects.create(
            session=session,
            role=ChatMessage.Role.ASSISTANT,
            content=reply.text,
            sources=reply.sources,
            provider=reply.provider,
            latency_ms=reply.latency_ms,
        )
        session.save(update_fields=["last_active"])
        return Response(
            {
                "session_id": str(session.id),
                "message_id": msg.id,
                "reply": reply.text,
                "sources": reply.sources,
                "provider": reply.provider,
            }
        )


class SuggestionsView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        defaults = [
            "How do I enroll online?",
            "What are the requirements for freshmen?",
            "Is tuition free at TUP?",
            "How can I apply for a scholarship?",
        ]
        faqs = list(FAQ.objects.filter(is_active=True).order_by("order").values_list("question", flat=True)[:4])
        return Response({"suggestions": faqs or defaults, "provider": llm.active_provider()})


class FeedbackView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "chat"

    def post(self, request):
        ser = ChatFeedbackSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        updated = ChatMessage.objects.filter(
            pk=ser.validated_data["message_id"], session_id=ser.validated_data["session_id"], role=ChatMessage.Role.ASSISTANT
        ).update(helpful=ser.validated_data["helpful"])
        if not updated:
            return Response({"detail": "Message not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response({"ok": True})
