# Dashboard de Campañas

# Requisitos

Antes de ejecutar el proyecto se necesita tener instalado:

- Node.js - v18
- MySQL o XAMPP para la DB
- npm


# Estructura

CAMPANA-API

    backend
        src
           db
            connection.js
           routes
            campaingns.routes.js
           worker
            campaingnWorker.js
        .env.example
        package-lock.json
        package.json
        server.js

    front
        public
        src
            App.css
            App.jsx
            index.css
            main.jsx
        package-lock.json
        package.json
        
    sql
        campana_systema.sql

    README.md
    

# Configuración de la base de datos

1. Abrir **phpMyAdmin** o MySQL.
2. Crear base de datos llamada: `campana_system`
3. Importar el script SQL ubicado en [Script DB](sql/campana_system.sql).


# Instalación Backend/Server/Conexion a DB

Si hay problemas de permisos con la terminal al momento de instalar dependecias pueden ejecutar este comando = Set-ExecutionPolicy RemoteSigned -Scope CurrentUser

1. En la terminal entrar al subcarpeta backend = cd backend
2. Instalamos dependencias = npm install
3. Crear un archivo .env dentro de la carpeta backend usando como referencia [ENV Ejemplo](backend/.env.example).

    PORT=3000
    DB_HOST=localhost
    DB_PORT=3306
    DB_USER=root
    DB_PASSWORD=
    DB_NAME=campana_system

4. Ejecutar el servidor = npm run dev
5. Se debera ejecutar en la URL [SERVER RUTA](http://localhost:3000), en pantalla aparecera este mensaje **API Campaigns funcionando**.

# Instalación Front/React
1. En la terminal entrar al subcarpeta front = cd front
2. Instalamos dependencias = npm install
3. Ejecutar el proyecto front = npm run dev
5. Se debera ejecutar en la URL [PROYECTO RUTA](http://localhost:5173), en pantlla aparecera el admin de campañas.