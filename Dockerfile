FROM node:24-bookworm-slim AS build
WORKDIR /workspace
COPY package*.json ./
RUN npm ci
COPY index.html vite.config.ts tsconfig.json ./
COPY src ./src
COPY public ./public
RUN npm run build

FROM python:3.11-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PORT=8000 APP_ENV=production
WORKDIR /srv
COPY requirements.txt .
RUN pip install --disable-pip-version-check --no-cache-dir -r requirements.txt && useradd --system --create-home nexhem
# English OCR stays local. Pin both model and upstream license to one revision.
ADD --chmod=0644 --checksum=sha256:7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2 https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/87416418657359cb625c412a48b6e1d6d41c29bd/eng.traineddata /opt/tessdata/eng.traineddata
ADD --chmod=0644 --checksum=sha256:cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30 https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/87416418657359cb625c412a48b6e1d6d41c29bd/LICENSE /opt/tessdata/LICENSE
RUN chmod 0755 /opt/tessdata
ENV TESSDATA_PREFIX=/opt/tessdata
COPY --from=build /workspace/dist ./dist
COPY app.py migrate.py skills.json ./
COPY nexhem ./nexhem
RUN mkdir /srv/data && chown nexhem /srv/data
ENV DATABASE_URL=sqlite:////srv/data/nexhem.db
USER nexhem
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s CMD python -c "import os,urllib.request;urllib.request.urlopen('http://127.0.0.1:'+os.getenv('PORT','8000')+'/ready',timeout=4)"
CMD ["sh","-c","python migrate.py && exec gunicorn --bind 0.0.0.0:$PORT --workers 1 --threads 4 --timeout 120 app:app"]
