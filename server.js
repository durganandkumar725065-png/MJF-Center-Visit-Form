
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const { sql, connectDB } = require("./config/db");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: "100kb" }));
app.use(express.static(__dirname));

// Home route
app.get("/", (req, res) => {
    res.send("MJF Center Visit Backend Running");
});

// Visitor submission API
app.post("/api/visitors", async (req, res) => {
    try {
        const {
            name,
            email,
            phone,
            age,
            qualification,
            district,
            purpose,
            course,
            feedback
        } = req.body || {};

        // Required field validation
        if (
            !name || !email || !phone || !age ||
            !qualification || !district
        ) {
            return res.status(400).json({
                message: "Please fill all required fields."
            });
        }

        const ageNumber = Number(age);

        if (
            !Number.isInteger(ageNumber) ||
            ageNumber < 1 ||
            ageNumber > 120
        ) {
            return res.status(400).json({
                message: "Invalid age."
            });
        }

        // Database connection
        const pool = await connectDB();

        if (!pool) {
            throw new Error("Database connection pool unavailable.");
        }

        // Insert visitor data
        const result = await pool.request()
            .input("name", sql.NVarChar(100), name.trim())
            .input("email", sql.NVarChar(150), email.trim())
            .input("phone", sql.NVarChar(15), phone.trim())
            .input("age", sql.Int, ageNumber)
            .input("qualification", sql.NVarChar(100), qualification)
            .input("district", sql.NVarChar(100), district.trim())
            .input("purpose", sql.NVarChar(500), purpose || null)
            .input("course", sql.NVarChar(200), course || null)
            .input("feedback", sql.NVarChar(1000), feedback || null)
            .query(`
                INSERT INTO dbo.visitors
                (
                    name, email, phone, age, qualification,
                    district, purpose, course, feedback
                )
                VALUES
                (
                    @name, @email, @phone, @age, @qualification,
                    @district, @purpose, @course, @feedback
                )
            `);

        console.log("Visitor saved successfully.");

        return res.status(201).json({
            success: true,
            message: "Visitor details saved successfully."
        });

    } catch (error) {
        console.error("Visitor save error:", error);

        return res.status(500).json({
            success: false,
            message: "Could not save visitor details."
        });
    }
});

// Admin login API
app.post("/api/admin/login", (req, res) => {
    try {
        const { username, password } = req.body || {};

        if (
            !process.env.ADMIN_USERNAME ||
            !process.env.ADMIN_PASSWORD ||
            !process.env.JWT_SECRET
        ) {
            return res.status(500).json({
                message: "Admin environment settings are missing."
            });
        }

        if (
            typeof username !== "string" ||
            typeof password !== "string" ||
            username !== process.env.ADMIN_USERNAME ||
            password !== process.env.ADMIN_PASSWORD
        ) {
            return res.status(401).json({
                message: "Invalid username or password."
            });
        }

        const token = jwt.sign(
            { role: "admin", username },
            process.env.JWT_SECRET,
            { expiresIn: "2h" }
        );

        return res.json({
            token,
            message: "Login successful."
        });

    } catch (error) {
        console.error("Admin login error:", error);

        return res.status(500).json({
            message: "Admin login failed."
        });
    }
});

// Admin authentication middleware
function requireAdmin(req, res, next) {
    const authHeader = req.headers.authorization || "";

    const token = authHeader.startsWith("Bearer ")
        ? authHeader.slice(7)
        : "";

    if (!token) {
        return res.status(401).json({
            message: "Please log in as admin."
        });
    }

    try {
        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        if (decoded.role !== "admin") {
            return res.status(403).json({
                message: "Access denied."
            });
        }

        req.admin = decoded;
        next();

    } catch (error) {
        return res.status(401).json({
            message: "Session expired. Please log in again."
        });
    }
}

// Admin dashboard statistics
app.get("/api/admin/stats", requireAdmin, async (req, res) => {
    try {
        const pool = await connectDB();

        const result = await pool.request().query(`
            SELECT
                COUNT(*) AS totalVisitors,
                SUM(
                    CASE
                        WHEN CONVERT(date, visit_date) = CONVERT(date, GETDATE())
                        THEN 1
                        ELSE 0
                    END
                ) AS todayVisitors
            FROM dbo.visitors
        `);

        return res.json(result.recordset[0]);

    } catch (error) {
        console.error("Stats error:", error);

        return res.status(500).json({
            message: "Could not load statistics."
        });
    }
});

// Admin visitor list and search
app.get("/api/admin/visitors", requireAdmin, async (req, res) => {
    try {
        const search = String(req.query.search || "")
            .trim()
            .slice(0, 100);

        const pool = await connectDB();

        const result = await pool.request()
            .input("search", sql.NVarChar(100), `%${search}%`)
            .query(`
                SELECT TOP 1000
                    id,
                    name,
                    email,
                    phone,
                    age,
                    qualification,
                    district,
                    purpose,
                    course,
                    feedback,
                    visit_date
                FROM dbo.visitors
                WHERE
                    @search = '%%'
                    OR name LIKE @search
                    OR email LIKE @search
                    OR phone LIKE @search
                    OR district LIKE @search
                ORDER BY id DESC
            `);

        return res.json(result.recordset);

    } catch (error) {
        console.error("Visitors list error:", error);

        return res.status(500).json({
            message: "Could not load visitor records."
        });
    }
});

// Start server
app.listen(PORT, "0.0.0.0", async () => {
    console.log(`MJF Center Visit Server running on port ${PORT}`);

    try {
        await connectDB();
        console.log("Database connected successfully.");
    } catch (error) {
        console.error("Database connection failed:", error);
    }
});
