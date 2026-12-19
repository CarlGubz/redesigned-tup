from django.conf import settings
from rest_framework import serializers


class ChatRequestSerializer(serializers.Serializer):
    message = serializers.CharField(max_length=settings.CHATBOT["MAX_INPUT_CHARS"], trim_whitespace=True)
    session_id = serializers.UUIDField(required=False, allow_null=True)


class ChatFeedbackSerializer(serializers.Serializer):
    message_id = serializers.IntegerField()
    session_id = serializers.UUIDField()
    helpful = serializers.BooleanField()
