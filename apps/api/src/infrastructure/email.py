import smtplib
from email.message import EmailMessage

from apps.api.src.core.config import get_settings
from apps.api.src.core.logging import get_logger

logger = get_logger("email")


def send_email(
    *, to_email: str, subject: str, text_body: str, html_body: str | None = None
) -> bool:
    settings = get_settings()
    if settings.email_backend == "disabled":
        logger.info("email_disabled", to=to_email, subject=subject)
        return True

    if settings.email_backend == "console":
        logger.info("email_console", to=to_email, subject=subject, preview=text_body[:200])
        return True

    msg = EmailMessage()
    msg["From"] = f"{settings.app_name} <{settings.email_from}>"
    msg["To"] = to_email
    msg["Subject"] = subject
    msg.set_content(text_body)
    if html_body:
        msg.add_alternative(html_body, subtype="html")

    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as smtp:
            if settings.smtp_use_tls:
                smtp.starttls()
            if settings.smtp_user and settings.smtp_password:
                smtp.login(settings.smtp_user, settings.smtp_password)
            smtp.send_message(msg)
        logger.info("email_sent", to=to_email, subject=subject)
        return True
    except Exception as exc:
        logger.warning("email_send_failed", to=to_email, subject=subject, error=str(exc))
        return False
