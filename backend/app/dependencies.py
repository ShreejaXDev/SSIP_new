import uuid
from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models import HOD, Faculty, Role, User
from app.security import read_access_token

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")
Db = Annotated[Session, Depends(get_db)]


def current_user(token: Annotated[str, Depends(oauth2_scheme)], db: Db) -> User:
    subject = read_access_token(token)
    if not subject:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token", headers={"WWW-Authenticate": "Bearer"})
    try:
        user_id = uuid.UUID(subject)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Invalid token subject") from exc
    user = (
        db.query(User)
        .options(joinedload(User.faculty), joinedload(User.hod))
        .filter(User.id == user_id)
        .first()
    )
    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail="Inactive or unknown account")
    return user


CurrentUser = Annotated[User, Depends(current_user)]


def require_roles(*roles: Role):
    def checker(user: CurrentUser) -> User:
        if user.role not in roles:
            raise HTTPException(status_code=403, detail="Insufficient role")
        return user
    return checker


def scoped_department(user: User, db: Session) -> uuid.UUID | None:
    if user.role == Role.ADMIN:
        return None
    if user.role == Role.HOD:
        record = user.hod or db.query(HOD).filter_by(user_id=user.id).first()
    elif user.role == Role.FACULTY:
        record = user.faculty or db.query(Faculty).filter_by(user_id=user.id).first()
    else:
        record = None
    if not record:
        raise HTTPException(status_code=403, detail="Account has no assigned department")
    return record.department_id
