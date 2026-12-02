from pydantic import BaseModel, ConfigDict, Field

from app.db.models import UserRole

TIME_PATTERN = r"^([01][0-9]|2[0-3]):[0-5][0-9]$"


class LoginRequest(BaseModel):
    username: str
    password: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    username: str
    role: UserRole
    is_active: bool


class UserCreate(BaseModel):
    username: str = Field(min_length=3, max_length=64)
    password: str = Field(min_length=6, max_length=72)
    role: UserRole = UserRole.user


class UserUpdate(BaseModel):
    username: str | None = Field(default=None, min_length=3, max_length=64)
    password: str | None = Field(default=None, min_length=6, max_length=72)
    role: UserRole | None = None
    is_active: bool | None = None


class ProfileUpdate(BaseModel):
    current_password: str
    username: str | None = Field(default=None, min_length=3, max_length=64)
    new_password: str | None = Field(default=None, min_length=6, max_length=72)


# ---------- Расписание ----------

class ScheduleEvent(BaseModel):
    time: str = Field(pattern=TIME_PATTERN, examples=["08:00"])
    state: bool


class RelayConfigItem(BaseModel):
    id: int
    name: str | None = Field(default=None, min_length=1, max_length=32)
    default_state: bool | None = None
    schedule_enabled: bool | None = None
    schedule: list[ScheduleEvent] | None = None


class ControllerConfigUpdate(BaseModel):
    device_name: str | None = Field(default=None, min_length=1, max_length=32)
    tz_offset_minutes: int | None = Field(default=None, ge=-720, le=840)
    tz_label: str | None = Field(default=None, min_length=1, max_length=32)
    ntp_host: str | None = Field(default=None, min_length=1, max_length=64)
    ntp_interval_seconds: int | None = Field(default=None, ge=60, le=86400)
    relays: list[RelayConfigItem] | None = None


class RelayConfigOut(BaseModel):
    id: int
    name: str
    default_state: bool
    schedule_enabled: bool = False
    schedule: list[ScheduleEvent] = Field(default_factory=list)


class ControllerConfigOut(BaseModel):
    device_name: str
    tz_offset_minutes: int = 180
    tz_label: str = ""
    ntp_host: str = "pool.ntp.org"
    ntp_interval_seconds: int = 10800
    relays: list[RelayConfigOut]


class NextEventOut(BaseModel):
    time: str
    state: bool
    in_minutes: int


class RelayScheduleStatus(BaseModel):
    id: int
    schedule_enabled: bool = False
    events_count: int = 0
    next: NextEventOut | None = None


class ScheduleStatusOut(BaseModel):
    available: bool = False
    synced: bool = False
    unix_time: int = 0
    local_time: str = ""
    last_sync_ago_seconds: int | None = None
    next_sync_in_seconds: int = 0
    sync_count: int = 0
    last_error: str = ""
    tz_offset_minutes: int = 0
    tz_label: str = ""
    ntp_host: str = ""
    ntp_interval_seconds: int = 0
    relays: list[RelayScheduleStatus] = Field(default_factory=list)


class TimeSyncResult(BaseModel):
    success: bool
    error: str = ""
    status: ScheduleStatusOut | None = None


# ---------- Устройства ----------

class RelayOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    relay_id: int
    name: str
    state: bool
    schedule_enabled: bool = False


class ControllerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    ip: str
    name: str
    version: str
    is_online: bool
    time_synced: bool = False
    relays: list[RelayOut]


class StateRequest(BaseModel):
    state: bool