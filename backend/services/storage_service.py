import tempfile
from pathlib import Path

import boto3
from botocore.config import Config

from backend.config import get_settings


class StorageService:
    """S3-compatible object storage operations (Tigris)."""

    def __init__(self):
        settings = get_settings()
        self._client = boto3.client(
            "s3",
            aws_access_key_id=settings.tigris_access_key_id,
            aws_secret_access_key=settings.tigris_secret_access_key,
            endpoint_url=settings.tigris_endpoint_url,
            region_name="auto",
            config=Config(s3={"addressing_style": "path"}),
        )
        self._bucket = settings.tigris_bucket_name

    def generate_presigned_put_url(
        self, object_key: str, content_type: str, expires_in: int = 3600
    ) -> str:
        return self._client.generate_presigned_url(
            "put_object",
            Params={
                "Bucket": self._bucket,
                "Key": object_key,
                "ContentType": content_type,
            },
            ExpiresIn=expires_in,
        )

    def generate_presigned_get_url(
        self, object_key: str, expires_in: int = 3600
    ) -> str:
        return self._client.generate_presigned_url(
            "get_object",
            Params={
                "Bucket": self._bucket,
                "Key": object_key,
            },
            ExpiresIn=expires_in,
        )

    def download_to_tempfile(self, object_key: str, suffix: str = "") -> Path:
        """Download an S3 object to a temporary file and return its path.

        Uses get_object directly instead of download_fileobj to avoid the
        HeadObject call that the S3 TransferManager makes (Tigris returns 403
        for HeadObject).
        """
        tmp = tempfile.NamedTemporaryFile(delete=False, suffix=suffix)
        response = self._client.get_object(Bucket=self._bucket, Key=object_key)
        for chunk in response["Body"].iter_chunks():
            tmp.write(chunk)
        tmp.close()
        return Path(tmp.name)

    def delete_object(self, object_key: str) -> None:
        self._client.delete_object(Bucket=self._bucket, Key=object_key)

    def move_object(self, old_key: str, new_key: str) -> None:
        """Copy an object to a new key and delete the original."""
        self._client.copy_object(
            Bucket=self._bucket,
            CopySource={"Bucket": self._bucket, "Key": old_key},
            Key=new_key,
        )
        self._client.delete_object(Bucket=self._bucket, Key=old_key)
