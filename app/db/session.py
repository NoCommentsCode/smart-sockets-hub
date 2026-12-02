from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import settings
from app.db.models import Base

engine = create_async_engine(settings.database_url, echo=False)
SessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

# Колонки, добавленные после первого релиза. create_all их не создаёт
# в уже существующих таблицах — добираем вручную (идемпотентно).
_EXTRA_COLUMNS = (
    ("controllers", "time_synced", "BOOLEAN NOT NULL DEFAULT 0"),
    ("relays", "schedule_enabled", "BOOLEAN NOT NULL DEFAULT 0"),
)


async def init_db() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        if engine.dialect.name == "sqlite":
            for table, column, ddl in _EXTRA_COLUMNS:
                rows = (await conn.exec_driver_sql("PRAGMA table_info(%s)" % table)).fetchall()
                if column not in [row[1] for row in rows]:
                    await conn.exec_driver_sql(
                        "ALTER TABLE %s ADD COLUMN %s %s" % (table, column, ddl)
                    )
                    print("DB: добавлена колонка %s.%s" % (table, column))


async def get_db():
    async with SessionLocal() as session:
        yield session