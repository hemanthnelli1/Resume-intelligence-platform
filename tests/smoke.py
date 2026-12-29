"""Opt-in smoke test for a local container. Uses synthetic records and erases the guest."""

import io
import json
import os
import requests
import pymupdf

url = "http://127.0.0.1:" + str(int(os.getenv("SMOKE_PORT", "8075")))
with requests.Session() as http:

    def call(method, path, **kwargs):
        response = http.request(method, url + path, timeout=35, **kwargs)
        response.raise_for_status()
        return response

    assert call("GET", "/ready").json()["status"] == "ready"
    http.headers["X-CSRF"] = call("GET", "/api/bootstrap").json()["csrf"]
    http.headers["X-CSRF"] = call("POST", "/api/auth/guest", json={}).json()["csrf"]
    try:
        with pymupdf.open() as pdf:
            pdf.new_page().insert_text(
                (40, 40), "Skills: Python, Docker\nProjects\nBuilt 3 Python services"
            )
            data = pdf.tobytes()
        res = call(
            "POST",
            "/api/analyze",
            files={"file": ("sample.pdf", io.BytesIO(data), "application/pdf")},
        )
        messages = [
            json.loads(l[6:]) for l in res.text.splitlines() if l.startswith("data: ")
        ]
        assert "version" in messages[-1], messages[-1]
        vid = messages[-1]["version"]
        call(
            "POST",
            "/api/jobs",
            data={"name": "Synthetic role", "body": "Required: Python, Docker, Java"},
        )
        state = call("GET", "/api/state").json()
        assert (
            state["active"]["id"] == vid and state["jobs"][0]["match"]["coverage"] == 67
        )
        call("GET", f"/api/version/{vid}/preview/1")
        with pymupdf.open() as original, pymupdf.open() as scan:
            original.new_page().insert_text(
                (48, 90), "Python Engineering Experience", fontsize=25
            )
            image = original[0].get_pixmap(matrix=pymupdf.Matrix(2, 2)).tobytes("png")
            page = scan.new_page()
            page.insert_image(page.rect, stream=image)
            res = call(
                "POST",
                "/api/analyze",
                files={
                    "file": (
                        "scan.pdf",
                        io.BytesIO(scan.tobytes(deflate=True)),
                        "application/pdf",
                    )
                },
            )
            assert '"version"' in res.text, res.text
            assert "Python" in call("GET", "/api/state").json()["active"]["body"]
        print(
            "Container smoke passed. PDF, page preview, persistence, job match and image-only OCR checked."
        )
    finally:
        call("POST", "/api/logout", json={})
