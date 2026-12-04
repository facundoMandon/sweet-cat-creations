import {
  Model,
  DataTypes,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
} from "sequelize";
import { sequelize } from "../config/database.js";

/** Precio de un producto antes y después de un ajuste masivo. */
export interface AjusteDetalle {
  ProdID: number;
  ProdNombre: string;
  PrecioAnterior: number;
  PrecioNuevo: number;
  MayoristaAnterior: number | null;
  MayoristaNuevo: number | null;
}

/**
 * Historial de ajustes masivos de precios (p. ej. +23% por inflación).
 * Guarda los precios anteriores de cada producto para poder revertir.
 */
export class AjustePrecio extends Model<
  InferAttributes<AjustePrecio>,
  InferCreationAttributes<AjustePrecio>
> {
  declare AjusteID: CreationOptional<number>;
  declare Porcentaje: number;
  declare Redondeo: number;
  declare UsuarioID: number | null;
  declare Detalle: AjusteDetalle[];
  declare Revertido: CreationOptional<boolean>;
  declare RevertidoEn: CreationOptional<Date | null>;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;
}

AjustePrecio.init(
  {
    AjusteID: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    Porcentaje: { type: DataTypes.DECIMAL(6, 2), allowNull: false },
    Redondeo: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    UsuarioID: { type: DataTypes.INTEGER, allowNull: true },
    Detalle: { type: DataTypes.JSONB, allowNull: false },
    Revertido: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    RevertidoEn: { type: DataTypes.DATE, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { sequelize, tableName: "ajustes_precio", timestamps: true }
);
