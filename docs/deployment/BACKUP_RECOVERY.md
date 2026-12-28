# Backup & Recovery Guide

## PostgreSQL + PostGIS Backup
```powershell
# Logical custom-format backup (safe, portable, non-destructive)
docker exec crewline-db pg_dump -U crewline -Fc crewline > crewline_backup.dump
```

## Restore Verification Drill (Always Test Into a Disposable DB)
```powershell
docker exec crewline-db createdb -U crewline crewline_restore_check
Get-Content -Encoding Byte crewline_backup.dump | docker exec -i crewline-db pg_restore -U crewline -d crewline_restore_check
docker exec crewline-db psql -U crewline -d crewline_restore_check -c "SELECT count(*) FROM users; SELECT PostGIS_Version();"
```
- In production, enable automated daily snapshots + WAL/PITR archiving and perform quarterly restore drills into isolated environments.
- Back up private object storage (`verification-docs/`) with versioning enabled.
- Never run destructive `DROP DATABASE` or `docker volume rm` commands without explicit approval and a verified backup.
