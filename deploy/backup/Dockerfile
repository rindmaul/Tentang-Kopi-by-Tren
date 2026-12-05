FROM postgres:18-alpine
RUN apk add --no-cache openssl rclone tzdata
COPY backup.sh /usr/local/bin/backup.sh
RUN chmod 0755 /usr/local/bin/backup.sh
USER postgres
CMD ["sh", "-c", "while true; do /usr/local/bin/backup.sh; sleep 3600; done"]
