from fastapi import FastAPI


def create_app() -> FastAPI:
    app = FastAPI(title="DocOrganizer API", version="0.1.0")
    return app


app = create_app()
