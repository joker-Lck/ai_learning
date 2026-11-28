@echo off
rem Start MySQL 8.4 using the initialized datadir (no Windows service registered).
set "MYSQL_HOME=C:\Program Files\MySQL\MySQL Server 8.4"
set "DATADIR=C:\ProgramData\MySQL\MySQL Server 8.4\data"
"%MYSQL_HOME%\bin\mysqld.exe" --datadir="%DATADIR%" --port=3306 --console
