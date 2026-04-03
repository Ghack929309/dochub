import boto3

from backend.config import get_settings


def get_s3_client():
    settings = get_settings()
    return boto3.client(
        "s3",
        aws_access_key_id=settings.tigris_access_key_id,
        aws_secret_access_key=settings.tigris_secret_access_key,
        endpoint_url=settings.tigris_endpoint_url,
    )


def generate_presigned_put_url(
    object_key: str, content_type: str, expires_in: int = 3600
) -> str:
    client = get_s3_client()
    settings = get_settings()
    return client.generate_presigned_url(
        "put_object",
        Params={
            "Bucket": settings.tigris_bucket_name,
            "Key": object_key,
            "ContentType": content_type,
        },
        ExpiresIn=expires_in,
    )
