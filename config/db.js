
const sql = require("mssql");
require("dotenv").config();

const config = {
    server: process.env.DB_SERVER,
    database: process.env.DB_DATABASE,
    port: 1433,
    options: {
        encrypt: true,
        trustServerCertificate: false
    },
    authentication: {
    type: "azure-active-directory-msi-app-service",
    options: {}

    },
    pool: {
        max: 10,
        min: 0,
        idleTimeoutMillis: 30000
    },
    connectionTimeout: 30000,
    requestTimeout: 30000
};

let poolPromise = null;

async function connectDB() {
    if (!poolPromise) {
        poolPromise = sql.connect(config)
            .then(pool => {
                console.log("Azure SQL Database Connected Successfully");
                return pool;
            })
            .catch(error => {
                poolPromise = null;
                console.error("Azure SQL FULL ERROR:");
console.dir(error, { depth: 8 });
console.error("Error code:", error.code);
console.error("Original error:", error.originalError);
console.error("Cause:", error.cause);
                throw error;
            });
    }

    return poolPromise;
}

module.exports = {
    sql,
    config,
    connectDB
};
