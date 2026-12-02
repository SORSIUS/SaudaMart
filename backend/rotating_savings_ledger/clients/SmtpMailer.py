import smtplib
import ssl
from email.message import EmailMessage

from ..Settings import Settings


class SmtpMailer:
    def __init__(self, settings: Settings, port: int):
        self.settings = settings
        self.port = port

    def send(self, message: EmailMessage) -> None:
        config = self.settings
        tls = ssl.create_default_context()
        if self.port == 465:
            connection = smtplib.SMTP_SSL(config.smtp_host, self.port, timeout=3, context=tls)
        else:
            connection = smtplib.SMTP(config.smtp_host, self.port, timeout=3)
        try:
            if self.port != 465:
                connection.starttls(context=tls)
            connection.login(config.smtp_username, config.smtp_password)
            connection.send_message(message)
        finally:
            connection.close()
