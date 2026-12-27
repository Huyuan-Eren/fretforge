@echo off
chcp 65001 >nul
setlocal EnableExtensions
title FretForge 指板工坊

pushd "%~dp0" >nul 2>&1
if errorlevel 1 (
    echo [错误] 无法切换到脚本所在目录：%~dp0
    pause
    exit /b 1
)

if not exist "package.json" (
    echo [错误] 当前目录未找到 package.json。
    echo 请将 start.bat 保留在项目根目录；如需放到桌面，请为其创建快捷方式。
    goto :fail
)

where node >nul 2>&1
if errorlevel 1 (
    echo [错误] 未检测到 Node.js，请先安装 Node.js ^(LTS^) 并重启终端或电脑后再试。
    goto :fail
)

where npm >nul 2>&1
if errorlevel 1 (
    echo [错误] 未检测到 npm，请检查 Node.js 安装及系统 PATH 配置。
    goto :fail
)

if not exist "node_modules\.bin\vite.cmd" (
    echo [信息] 未检测到完整依赖，正在执行 npm install...
    call npm install
    if errorlevel 1 (
        echo [错误] 依赖安装失败，请检查网络连接或 npm 源配置。
        goto :fail
    )
)

if /i "%~1"=="preview" (
    if not exist "dist\index.html" (
        echo [信息] 未检测到构建产物，正在执行生产构建...
        call npm run build
        if errorlevel 1 (
            echo [错误] 生产构建失败。
            goto :fail
        )
    )
    echo [信息] 正在启动 FretForge 指板工坊 ^(预览模式^)...
    echo [提示] 浏览器将自动打开；保持本窗口运行，按 Ctrl+C 可停止服务。
    call npm run preview -- --host localhost --port 4173 --open
) else (
    echo [信息] 正在启动 FretForge 指板工坊 ^(开发模式^)...
    echo [提示] 浏览器将自动打开；保持本窗口运行，按 Ctrl+C 可停止服务。
    call npm run dev -- --host localhost --port 5173 --open
)

set "EXIT_CODE=%ERRORLEVEL%"
if not "%EXIT_CODE%"=="0" (
    echo.
    echo [错误] 服务异常退出 ^(退出码: %EXIT_CODE%^)。
    goto :fail
)

popd
endlocal
exit /b 0

:fail
popd
endlocal
pause
exit /b 1
