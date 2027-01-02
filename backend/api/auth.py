"""
认证 API - 登录/注册/用户信息
"""
from fastapi import APIRouter, Depends, Request
from slowapi import Limiter

from backend.dependencies import (
    client_rate_key,
    create_token,
    require_auth,
)
from backend.schemas.models import (
    AuthResponse,
    BaseResponse,
    ChangePasswordRequest,
    LoginRequest,
    RegisterRequest,
    UserInfo,
)
from core.logger import error, user_login
from services.auth_service import auth_service

router = APIRouter()
_auth_limiter = Limiter(key_func=client_rate_key)


@router.post("/login", response_model=AuthResponse)
@_auth_limiter.limit("10/minute")
def login(request: Request, req: LoginRequest):
    """用户登录（限流：10次/分钟）"""
    try:
        result = auth_service.login_user(req.username, req.password)

        if not result["success"]:
            return AuthResponse(success=False, message=result["message"], error=result["message"])

        user = result["user"]
        # 存量兼容：role='user' 映射为 'student'
        raw_role = user.get("role", "user")
        role = "student" if raw_role == "user" else raw_role
        token = create_token(user["id"], user["username"], role)

        user_login(req.username, True)

        # 记录登录活动
        try:
            import json

            from data.db_operations import assessment_db
            if assessment_db.connect():
                assessment_db.cursor.execute(
                    "INSERT INTO learning_activities (user_id, activity_type, metadata) VALUES (?, ?, ?)",
                    (user['id'], 'login', json.dumps({"action": "用户登录"}, ensure_ascii=False))
                )
                assessment_db.conn.commit()
                assessment_db.close()
        except Exception:
            pass

        return AuthResponse(
            success=True,
            message=result["message"],
            user=UserInfo(
                id=user["id"],
                username=user["username"],
                role=role,
                email=user.get("email"),
            ),
            token=token,
        )
    except Exception as e:
        error(f"登录失败: {e}")
        return AuthResponse(success=False, message="登录失败，请稍后重试", error=str(e))


@router.post("/register", response_model=AuthResponse)
@_auth_limiter.limit("5/minute")
def register(request: Request, req: RegisterRequest):
    """用户注册（限流：5次/分钟）"""
    try:
        result = auth_service.register_user(
            req.username, req.password, req.email, role=req.role.value
        )

        if not result["success"]:
            return AuthResponse(success=False, message=result["message"], error=result["message"])

        # 注册成功后自动登录，返回 token（用户结构与登录一致）
        user_id = result.get("user_id", 0)
        role_value = req.role.value
        token = create_token(user_id, req.username, role_value)

        return AuthResponse(
            success=True,
            message=result["message"],
            user=UserInfo(
                id=user_id,
                username=req.username,
                role=role_value,
                email=req.email,
            ),
            token=token,
        )
    except Exception as e:
        error(f"注册失败: {e}")
        return AuthResponse(success=False, message="注册失败，请稍后重试", error=str(e))


@router.get("/me", response_model=AuthResponse)
def get_me(user: dict = Depends(require_auth)):
    """获取当前用户信息（与登录/注册返回结构一致）"""
    try:
        raw_role = user.get("role", "user")
        role = "student" if raw_role == "user" else raw_role
        return AuthResponse(
            success=True,
            user=UserInfo(
                id=user["id"],
                username=user["username"],
                role=role,
                email=user.get("email"),
            ),
        )
    except Exception as e:
        error(f"获取用户信息失败: {e}")
        return AuthResponse(success=False, message="获取用户信息失败", error=str(e))


@router.post("/change-password", response_model=BaseResponse)
def change_password(
    req: ChangePasswordRequest,
    user: dict = Depends(require_auth),
):
    """修改密码"""
    try:
        result = auth_service.update_password(
            user.get("user_id") or user.get("id"), req.old_password, req.new_password
        )
        return BaseResponse(
            success=result["success"],
            message=result.get("message", ""),
            error=result.get("message") if not result["success"] else None,
        )
    except Exception as e:
        error(f"修改密码失败: {e}")
        return BaseResponse(success=False, message="修改密码失败，请稍后重试")


@router.post("/guest", response_model=AuthResponse)
def guest_login():
    """游客模式登录"""
    try:
        token = create_token(0, "游客", "guest")
        return AuthResponse(
            success=True,
            message="已进入游客模式",
            user=UserInfo(id=0, username="游客", role="guest"),
            token=token,
        )
    except Exception as e:
        error(f"游客登录失败: {e}")
        return AuthResponse(success=False, message="游客登录失败", error=str(e))
