from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool, text

from apps.api.src.core.config import get_settings
from apps.api.src.infrastructure.models_registry import Base

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

settings = get_settings()
config.set_main_option("sqlalchemy.url", settings.database_url)

target_metadata = Base.metadata

# Ignore PostGIS/extension internal tables dynamically (plus fallback names) during autogenerate/check.
EXCLUDE_TABLES = {"spatial_ref_sys", "topology", "layer"}
_EXTENSION_TABLES: set[str] = set()


def _load_extension_tables(connection) -> set[str]:
    rows = connection.execute(
        text(
            """
            SELECT c.relname
            FROM pg_class c
            JOIN pg_depend d ON d.objid = c.oid
            WHERE d.deptype = 'e'
              AND c.relkind IN ('r', 'p', 'v', 'm')
            """
        )
    ).scalars().all()
    return set(rows) | EXCLUDE_TABLES


def include_object(object_, name, type_, reflected, compare_to):
    if type_ == "table" and name in _EXTENSION_TABLES:
        return False
    if type_ == "index" and reflected:
        tbl = getattr(object_, "table", None)
        if tbl is not None and tbl.name in _EXTENSION_TABLES:
            return False
    return True


def run_migrations_offline() -> None:
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        include_object=include_object,
        compare_type=True,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    global _EXTENSION_TABLES
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    # Load extension-owned tables in a separate closed connection so Alembic owns the migration txn.
    with connectable.connect() as probe_conn:
        _EXTENSION_TABLES = _load_extension_tables(probe_conn)
    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            include_object=include_object,
            compare_type=True,
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
