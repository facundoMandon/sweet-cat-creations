import {
  Model,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
} from "sequelize";
import { sequelize } from "../config/database.js";

export class Producto extends Model<
  InferAttributes<Producto>,
  InferCreationAttributes<Producto>
> {
  declare ProdID: number;
  declare ProdNombre: string;
  declare ProdDescripcion: string | null;
  declare CatID: number;
  declare SubCatID: number;
  declare ProdEstadoID: number;
  declare ProdImg: string | null;
  declare ProdImgPublicId: string | null;
  declare EsCombo: boolean;
  /** Si el cliente puede escribir un texto personalizado (dedicatoria) al comprarlo. */
  declare PermiteTexto: boolean;
  declare ProdPrecio: number;
  /** Precio mayorista opcional: null si el producto tiene un único precio. */
  declare ProdPrecioMayorista: number | null;

  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

Producto.init(
  {
    ProdID: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },

    ProdNombre: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },

    ProdDescripcion: {
      type: DataTypes.TEXT,
      allowNull: true,
    },

    CatID: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },

    SubCatID: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },

    ProdEstadoID: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },

    ProdImg: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },

    ProdImgPublicId: {
      type: DataTypes.STRING(200),
      allowNull: true,
    },

    EsCombo: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },

    PermiteTexto: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },

    ProdPrecio: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
    },

    ProdPrecioMayorista: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: true,
    },

    createdAt: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
    },

    updatedAt: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    tableName: "productos",
    timestamps: true,
  }
);