import logging
import tempfile
import time
from pathlib import Path

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

from backend.config import get_settings

logger = logging.getLogger(__name__)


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

    def _get_object_with_retry(
        self, object_key: str, max_retries: int = 3
    ) -> dict:
        """Get an S3 object with retry + backoff for transient Tigris 403s."""
        for attempt in range(max_retries):
            try:
                return self._client.get_object(
                    Bucket=self._bucket, Key=object_key
                )
            except ClientError as e:
                code = e.response["Error"].get("Code", "")
                if code in ("403", "Forbidden") and attempt < max_retries - 1:
                    wait = 2 ** attempt
                    logger.warning(
                        "Tigris 403 on get_object %s (attempt %d/%d), retrying in %ds",
                        object_key, attempt + 1, max_retries, wait,
                    )
                    time.sleep(wait)
                    continue
                raise
        raise RuntimeError(f"get_object failed after {max_retries} retries")

    def download_to_tempfile(self, object_key: str, suffix: str = "") -> Path:
        """Download an S3 object to a temporary file and return its path.

        Uses get_object directly instead of download_fileobj to avoid the
        HeadObject call that the S3 TransferManager makes (Tigris returns 403
        for HeadObject).  Retries on transient 403 errors.
        """
        tmp = tempfile.NamedTemporaryFile(delete=False, suffix=suffix)
        response = self._get_object_with_retry(object_key)
        for chunk in response["Body"].iter_chunks():
            tmp.write(chunk)
        tmp.close()
        return Path(tmp.name)

    def delete_object(self, object_key: str) -> None:
        self._client.delete_object(Bucket=self._bucket, Key=object_key)

    def move_object(self, old_key: str, new_key: str) -> None:
        """Move an object by downloading and re-uploading.

        Avoids copy_object which can trigger HeadObject (403 on Tigris).
        Retries on transient 403 errors.
        """
        response = self._get_object_with_retry(old_key)
        body = response["Body"].read()
        content_type = response.get("ContentType", "application/octet-stream")
        self._client.put_object(
            Bucket=self._bucket, Key=new_key, Body=body, ContentType=content_type,
        )
        self._client.delete_object(Bucket=self._bucket, Key=old_key)
