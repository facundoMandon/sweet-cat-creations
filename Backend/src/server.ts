// Arranque real del backend.
// Este archivo se encarga de iniciar el servidor y conectarse a la base de datos.

import "dotenv/config";
import app from "./app.js";
import { sequelize } from "./config/database.js";
import "./models/index.js";
import { ensureEstados } from "./utils/estados.js";

const PORT = process.env.PORT || 3001;

async function start() {
  try {
    await sequelize.authenticate( );

    console.log("Conectado a Neon PostgreSQL");

    // Sólo crea tablas que no existan; nunca altera ni borra las existentes.
    // Los cambios de esquema van por scripts en Backend/sql (ver README).
    await sequelize.sync({ alter: process.env["DB_SYNC_ALTER"] === "true" });

    console.log("Tablas sincronizadas");

    await ensureEstados();

    console.log("Estados verificados");

    app.listen(PORT, () => {
      console.log(`Backend ejecutándose en ${PORT}`);
    });
  } catch (error) {
    console.error("Error iniciando backend:", error);
    process.exit(1);
  }
}

start();