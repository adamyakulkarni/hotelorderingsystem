// src/server.js
const express = require('express');
const mysql = require('mysql2/promise');
const path = require('path');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
require('dotenv').config({ override: true });

const { seedDatabase } = require('./seed-mysql');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const JWT_SECRET = process.env.JWT_SECRET || 'tablemate_secure_jwt_secret_key_2026';

// Create MySQL Connection Pool
const pool = mysql.createPool({
  host: process.env.MYSQL_HOST || '127.0.0.1',
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD || 'root1234',
  database: process.env.MYSQL_DATABASE || 'tablemate',
  port: Number(process.env.MYSQL_PORT) || 3306,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  ssl: process.env.MYSQL_SSL === 'true' ? { rejectUnauthorized: false } : false
});

// Initialize Schema & Seed Data if necessary
async function initDB() {
  await seedDatabase(pool);
  console.log("MySQL Database Connected & Schema Verified.");
}

// ============================================================================
// AUTHENTICATION & AUTHORIZATION MIDDLEWARE
// ============================================================================

function generateToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      restaurant_id: user.restaurant_id || null
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) {
    return res.status(401).json({ error: "Authentication required. Please sign in." });
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(403).json({ error: "Session expired or invalid. Please sign in again." });
    }
    req.user = decoded;
    next();
  });
}

function optionalAuth(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) {
    req.user = null;
    return next();
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    req.user = err ? null : decoded;
    next();
  });
}

function requireRole(roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: "Access denied: insufficient permissions" });
    }
    next();
  };
}

// Distance calculation formula (Haversine km)
function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * (Math.PI / 180)) *
    Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) ** 2;
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

// ============================================================================
// AUTHENTICATION ROUTES
// ============================================================================

// POST /api/auth/register
app.post('/api/auth/register', async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      role = 'customer',
      phone = '',
      restaurantName,
      address,
      lat,
      lng,
      openingTime,
      closingTime,
      imageUrl
    } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ error: "Name, email and password are required." });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters." });
    }

    const cleanEmail = email.trim().toLowerCase();
    const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [cleanEmail]);
    if (existing.length > 0) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const validRole = ['admin', 'restaurant', 'customer'].includes(role) ? role : 'customer';

    let restaurantId = null;

    if (validRole === 'restaurant') {
      const restName = restaurantName || `${name}'s Restaurant`;
      const restAddress = address || 'Central City';
      const restLat = parseFloat(lat) || 12.9716;
      const restLng = parseFloat(lng) || 77.5946;
      const restOpen = openingTime || '09:00';
      const restClose = closingTime || '22:00';
      const restImg = imageUrl || 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=500';

      const [restResult] = await pool.query(
        `INSERT INTO restaurants (name, address, lat, lng, image_url, opening_time, closing_time)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [restName, restAddress, restLat, restLng, restImg, restOpen, restClose]
      );
      restaurantId = restResult.insertId;

      const defaultTables = [
        [restaurantId, "T1", 2, 25, 30, 'AVAILABLE'],
        [restaurantId, "T2", 4, 75, 30, 'AVAILABLE'],
        [restaurantId, "T3", 4, 25, 70, 'AVAILABLE'],
        [restaurantId, "T4", 6, 75, 70, 'AVAILABLE']
      ];
      await pool.query(
        `INSERT INTO tables (restaurant_id, table_number, capacity, pos_x, pos_y, status) VALUES ?`,
        [defaultTables]
      );
    }

    const [userResult] = await pool.query(
      `INSERT INTO users (name, email, password_hash, role, restaurant_id, phone)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [name, cleanEmail, passwordHash, validRole, restaurantId, phone]
    );

    const userId = userResult.insertId;

    if (restaurantId) {
      await pool.query('UPDATE restaurants SET owner_id = ? WHERE id = ?', [userId, restaurantId]);
    }

    const userObj = {
      id: userId,
      name,
      email: cleanEmail,
      role: validRole,
      restaurant_id: restaurantId,
      phone
    };

    const token = generateToken(userObj);

    res.json({
      success: true,
      token,
      user: userObj,
      message: "Account created successfully!"
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/auth/login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }

    const cleanEmail = email.trim().toLowerCase();
    const [rows] = await pool.query(
      `SELECT u.*, r.name AS restaurant_name
       FROM users u
       LEFT JOIN restaurants r ON u.restaurant_id = r.id
       WHERE u.email = ?`,
      [cleanEmail]
    );

    if (rows.length === 0) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const user = rows[0];
    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const userObj = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      restaurant_id: user.restaurant_id,
      restaurant_name: user.restaurant_name,
      phone: user.phone
    };

    const token = generateToken(userObj);

    res.json({
      success: true,
      token,
      user: userObj,
      message: `Welcome back, ${user.name}!`
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/auth/me
app.get('/api/auth/me', authenticateToken, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT u.id, u.name, u.email, u.role, u.restaurant_id, u.phone, u.created_at,
              r.name AS restaurant_name, r.address AS restaurant_address
       FROM users u
       LEFT JOIN restaurants r ON u.restaurant_id = r.id
       WHERE u.id = ?`,
      [req.user.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "User not found." });
    }

    res.json({ user: rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/auth/profile
app.put('/api/auth/profile', authenticateToken, async (req, res) => {
  try {
    const { name, phone, password } = req.body;
    const updates = [];
    const params = [];

    if (name) {
      updates.push('name = ?');
      params.push(name);
    }
    if (phone !== undefined) {
      updates.push('phone = ?');
      params.push(phone);
    }
    if (password && password.length >= 6) {
      const hash = await bcrypt.hash(password, 10);
      updates.push('password_hash = ?');
      params.push(hash);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: "No fields to update." });
    }

    params.push(req.user.id);
    await pool.query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);

    res.json({ success: true, message: "Profile updated successfully." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// PUBLIC RESTAURANT & BOOKING ROUTES
// ============================================================================

// 1. Get Nearby Restaurants
app.get('/api/restaurants/nearby', async (req, res) => {
  try {
    const userLat = parseFloat(req.query.lat) || 12.9716;
    const userLng = parseFloat(req.query.lng) || 77.5946;

    const [rows] = await pool.query("SELECT * FROM restaurants ORDER BY id ASC");

    const results = rows.map(r => ({
      ...r,
      distanceKm: parseFloat(calculateDistance(userLat, userLng, r.lat, r.lng).toFixed(2))
    })).sort((a, b) => a.distanceKm - b.distanceKm);

    res.json(results);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get single restaurant
app.get('/api/restaurants/:id', async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT * FROM restaurants WHERE id = ?", [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: "Restaurant not found" });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Get Menu
app.get('/api/restaurants/:id/menu', async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT * FROM menu_items WHERE restaurant_id = ? ORDER BY id ASC",
      [req.params.id]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. Get Tables & Slot Availability
app.get('/api/restaurants/:id/tables', async (req, res) => {
  try {
    const restaurantId = req.params.id;
    const timeSlot = req.query.arrivalTime || req.query.time || "";

    const [tables] = await pool.query(
      "SELECT * FROM tables WHERE restaurant_id = ?",
      [restaurantId]
    );

    if (!tables || tables.length === 0) {
      const defaultTables = [
        [restaurantId, "T1", 2, 25, 30, 'AVAILABLE'],
        [restaurantId, "T2", 4, 75, 30, 'AVAILABLE'],
        [restaurantId, "T3", 4, 25, 70, 'AVAILABLE'],
        [restaurantId, "T4", 6, 75, 70, 'AVAILABLE']
      ];

      await pool.query(
        `INSERT INTO tables (restaurant_id, table_number, capacity, pos_x, pos_y, status)
         VALUES ?`,
        [defaultTables]
      );
    }

    if (!timeSlot) {
      const [allTables] = await pool.query(
        `SELECT *, 'AVAILABLE' AS status FROM tables WHERE restaurant_id = ?`,
        [restaurantId]
      );
      return res.json(allTables);
    }

    const query = `
      SELECT t.*,
        CASE
          WHEN r.id IS NOT NULL THEN 'BOOKED'
          ELSE 'AVAILABLE'
        END AS status
      FROM tables t
      LEFT JOIN reservations r
        ON t.id = r.table_id
        AND r.arrival_time = ?
        AND r.status = 'CONFIRMED'
      WHERE t.restaurant_id = ?
    `;

    const [availabilityRows] = await pool.query(query, [timeSlot, restaurantId]);
    res.json(availabilityRows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 4. Checkout Endpoint
app.post('/api/checkout', optionalAuth, async (req, res) => {
  try {
    const {
      restaurantId,
      tableId,
      customerName,
      customerEmail = null,
      customerPhone = null,
      arrivalTime,
      cartItems
    } = req.body;

    if (
      !restaurantId ||
      !tableId ||
      !customerName ||
      !arrivalTime ||
      !cartItems ||
      cartItems.length === 0
    ) {
      return res.status(400).json({
        error: "Missing required booking details or empty cart"
      });
    }

    const [existing] = await pool.query(
      `SELECT id FROM reservations
       WHERE table_id = ?
       AND arrival_time = ?
       AND status = 'CONFIRMED'`,
      [tableId, arrivalTime]
    );

    if (existing.length > 0) {
      return res.status(409).json({
        error: "Table is already booked for this time slot."
      });
    }

    const totalAmount = cartItems.reduce(
      (sum, item) => sum + (item.price * item.quantity),
      0
    );

    const depositAmount = parseFloat((totalAmount * 0.20).toFixed(2));
    const userId = req.user ? req.user.id : null;

    const [result] = await pool.query(
      `INSERT INTO reservations
       (restaurant_id, table_id, user_id, customer_name, customer_email, customer_phone,
        arrival_time, deposit_paid, order_items_json, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'CONFIRMED')`,
      [
        restaurantId,
        tableId,
        userId,
        customerName,
        customerEmail || (req.user ? req.user.email : null),
        customerPhone || (req.user ? req.user.phone : null),
        arrivalTime,
        depositAmount,
        JSON.stringify(cartItems)
      ]
    );

    res.json({
      success: true,
      bookingId: result.insertId,
      totalAmount: parseFloat(totalAmount.toFixed(2)),
      depositPaid: depositAmount,
      message: "Reservation confirmed successfully."
    });

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// CUSTOMER RESERVATIONS ROUTE
// ============================================================================

app.get('/api/customer/reservations', authenticateToken, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT r.*, res.name AS restaurant_name, res.address AS restaurant_address,
              res.image_url AS restaurant_image, t.table_number, t.capacity AS table_capacity
       FROM reservations r
       JOIN restaurants res ON r.restaurant_id = res.id
       JOIN tables t ON r.table_id = t.id
       WHERE r.user_id = ? OR r.customer_email = ?
       ORDER BY r.id DESC`,
      [req.user.id, req.user.email]
    );

    const formatted = rows.map(row => ({
      ...row,
      order_items: typeof row.order_items_json === 'string'
        ? JSON.parse(row.order_items_json)
        : (row.order_items_json || [])
    }));

    res.json(formatted);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Customer Cancel Booking
app.patch('/api/customer/reservations/:id/cancel', authenticateToken, async (req, res) => {
  try {
    const resId = req.params.id;
    const [rows] = await pool.query(
      'SELECT * FROM reservations WHERE id = ? AND (user_id = ? OR customer_email = ?)',
      [resId, req.user.id, req.user.email]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: "Reservation not found or unauthorized." });
    }
    if (rows[0].status === 'CANCELLED') {
      return res.status(400).json({ error: "Reservation is already cancelled." });
    }

    await pool.query('UPDATE reservations SET status = "CANCELLED" WHERE id = ?', [resId]);
    res.json({ success: true, message: "Reservation cancelled successfully." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Customer Edit Booking (Update arrival time, name, contact)
app.put('/api/customer/reservations/:id', authenticateToken, async (req, res) => {
  try {
    const resId = req.params.id;
    const { customer_name, customer_phone, arrival_time } = req.body;

    const [rows] = await pool.query(
      'SELECT * FROM reservations WHERE id = ? AND (user_id = ? OR customer_email = ?)',
      [resId, req.user.id, req.user.email]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: "Reservation not found or unauthorized." });
    }

    const current = rows[0];
    if (current.status === 'CANCELLED') {
      return res.status(400).json({ error: "Cannot edit a cancelled reservation." });
    }

    // Double-booking check if arrival time is updated
    if (arrival_time && arrival_time !== current.arrival_time) {
      const [conflict] = await pool.query(
        `SELECT id FROM reservations
         WHERE table_id = ? AND arrival_time = ? AND status = 'CONFIRMED' AND id != ?`,
        [current.table_id, arrival_time, resId]
      );
      if (conflict.length > 0) {
        return res.status(409).json({ error: "This table is already booked for the selected arrival time." });
      }
    }

    await pool.query(
      `UPDATE reservations
       SET customer_name = COALESCE(?, customer_name),
           customer_phone = COALESCE(?, customer_phone),
           arrival_time = COALESCE(?, arrival_time)
       WHERE id = ?`,
      [customer_name || null, customer_phone !== undefined ? customer_phone : null, arrival_time || null, resId]
    );

    res.json({ success: true, message: "Reservation updated successfully." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// RESTAURANT PARTNER ROUTES
// ============================================================================

async function resolvePartnerRestaurantId(req) {
  if (req.user.role === 'admin' && req.query.restaurantId) {
    return parseInt(req.query.restaurantId, 10);
  }
  if (req.user.restaurant_id) {
    return req.user.restaurant_id;
  }
  const [rows] = await pool.query(
    'SELECT id FROM restaurants WHERE owner_id = ? LIMIT 1',
    [req.user.id]
  );
  if (rows.length > 0) {
    return rows[0].id;
  }
  return null;
}

app.get('/api/partner/my-restaurant', authenticateToken, requireRole(['restaurant', 'admin']), async (req, res) => {
  try {
    const restaurantId = await resolvePartnerRestaurantId(req);
    if (!restaurantId) {
      return res.status(404).json({ error: "No restaurant associated with your account yet." });
    }

    const [restRows] = await pool.query("SELECT * FROM restaurants WHERE id = ?", [restaurantId]);
    if (restRows.length === 0) {
      return res.status(404).json({ error: "Restaurant not found." });
    }

    const [tables] = await pool.query("SELECT * FROM tables WHERE restaurant_id = ? ORDER BY id ASC", [restaurantId]);
    const [menuItems] = await pool.query("SELECT * FROM menu_items WHERE restaurant_id = ? ORDER BY category, id ASC", [restaurantId]);
    const [reservations] = await pool.query(
      `SELECT r.*, t.table_number
       FROM reservations r
       JOIN tables t ON r.table_id = t.id
       WHERE r.restaurant_id = ?
       ORDER BY r.id DESC`,
      [restaurantId]
    );

    res.json({
      restaurant: restRows[0],
      tables,
      menuItems,
      reservations: reservations.map(r => ({
        ...r,
        order_items: typeof r.order_items_json === 'string'
          ? JSON.parse(r.order_items_json)
          : (r.order_items_json || [])
      }))
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/partner/my-restaurant', authenticateToken, requireRole(['restaurant', 'admin']), async (req, res) => {
  try {
    const restaurantId = await resolvePartnerRestaurantId(req);
    if (!restaurantId) return res.status(404).json({ error: "No restaurant linked to this account." });

    const { name, address, lat, lng, opening_time, closing_time, image_url } = req.body;
    await pool.query(
      `UPDATE restaurants
       SET name = COALESCE(?, name),
           address = COALESCE(?, address),
           lat = COALESCE(?, lat),
           lng = COALESCE(?, lng),
           opening_time = COALESCE(?, opening_time),
           closing_time = COALESCE(?, closing_time),
           image_url = COALESCE(?, image_url)
       WHERE id = ?`,
      [
        name,
        address,
        lat !== undefined ? parseFloat(lat) : null,
        lng !== undefined ? parseFloat(lng) : null,
        opening_time,
        closing_time,
        image_url,
        restaurantId
      ]
    );

    res.json({ success: true, message: "Restaurant profile updated successfully." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/partner/tables', authenticateToken, requireRole(['restaurant', 'admin']), async (req, res) => {
  try {
    const restaurantId = await resolvePartnerRestaurantId(req);
    if (!restaurantId) return res.status(404).json({ error: "No restaurant linked." });

    const { table_number, capacity = 4, pos_x = 50, pos_y = 50 } = req.body;
    if (!table_number) return res.status(400).json({ error: "Table number is required." });

    const [result] = await pool.query(
      `INSERT INTO tables (restaurant_id, table_number, capacity, pos_x, pos_y, status)
       VALUES (?, ?, ?, ?, ?, 'AVAILABLE')`,
      [restaurantId, table_number, parseInt(capacity, 10), parseFloat(pos_x), parseFloat(pos_y)]
    );

    res.json({
      success: true,
      id: result.insertId,
      message: `Table ${table_number} added.`
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/partner/tables/:id', authenticateToken, requireRole(['restaurant', 'admin']), async (req, res) => {
  try {
    const restaurantId = await resolvePartnerRestaurantId(req);
    const tableId = req.params.id;
    const { table_number, capacity, pos_x, pos_y } = req.body;

    await pool.query(
      `UPDATE tables
       SET table_number = COALESCE(?, table_number),
           capacity = COALESCE(?, capacity),
           pos_x = COALESCE(?, pos_x),
           pos_y = COALESCE(?, pos_y)
       WHERE id = ? AND restaurant_id = ?`,
      [
        table_number,
        capacity ? parseInt(capacity, 10) : null,
        pos_x !== undefined ? parseFloat(pos_x) : null,
        pos_y !== undefined ? parseFloat(pos_y) : null,
        tableId,
        restaurantId
      ]
    );

    res.json({ success: true, message: "Table updated." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/partner/tables/:id', authenticateToken, requireRole(['restaurant', 'admin']), async (req, res) => {
  try {
    const restaurantId = await resolvePartnerRestaurantId(req);
    await pool.query("DELETE FROM tables WHERE id = ? AND restaurant_id = ?", [req.params.id, restaurantId]);
    res.json({ success: true, message: "Table deleted." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/partner/menu', authenticateToken, requireRole(['restaurant', 'admin']), async (req, res) => {
  try {
    const restaurantId = await resolvePartnerRestaurantId(req);
    if (!restaurantId) return res.status(404).json({ error: "No restaurant linked." });

    const { name, price, category = 'Main Course', description = '', image_url = '' } = req.body;
    if (!name || price === undefined) return res.status(400).json({ error: "Dish name and price are required." });

    const [result] = await pool.query(
      `INSERT INTO menu_items (restaurant_id, name, price, category, description, image_url)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [restaurantId, name, parseFloat(price), category, description, image_url]
    );

    res.json({ success: true, id: result.insertId, message: `Dish '${name}' added to menu.` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/partner/menu/:id', authenticateToken, requireRole(['restaurant', 'admin']), async (req, res) => {
  try {
    const restaurantId = await resolvePartnerRestaurantId(req);
    const { name, price, category, description, image_url } = req.body;

    await pool.query(
      `UPDATE menu_items
       SET name = COALESCE(?, name),
           price = COALESCE(?, price),
           category = COALESCE(?, category),
           description = COALESCE(?, description),
           image_url = COALESCE(?, image_url)
       WHERE id = ? AND restaurant_id = ?`,
      [
        name,
        price !== undefined ? parseFloat(price) : null,
        category,
        description,
        image_url,
        req.params.id,
        restaurantId
      ]
    );

    res.json({ success: true, message: "Menu item updated." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/partner/menu/:id', authenticateToken, requireRole(['restaurant', 'admin']), async (req, res) => {
  try {
    const restaurantId = await resolvePartnerRestaurantId(req);
    await pool.query("DELETE FROM menu_items WHERE id = ? AND restaurant_id = ?", [req.params.id, restaurantId]);
    res.json({ success: true, message: "Menu item deleted." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/partner/reservations/:id', authenticateToken, requireRole(['restaurant', 'admin']), async (req, res) => {
  try {
    const restaurantId = await resolvePartnerRestaurantId(req);
    const { status } = req.body;
    if (!['CONFIRMED', 'COMPLETED', 'CANCELLED'].includes(status)) {
      return res.status(400).json({ error: "Invalid reservation status." });
    }

    const whereClause = req.user.role === 'admin'
      ? "WHERE id = ?"
      : "WHERE id = ? AND restaurant_id = ?";
    const params = req.user.role === 'admin' ? [status, req.params.id] : [status, req.params.id, restaurantId];

    await pool.query(`UPDATE reservations SET status = ? ${whereClause}`, params);
    res.json({ success: true, message: `Booking status updated to ${status}.` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Partner Edit Booking
app.put('/api/partner/reservations/:id', authenticateToken, requireRole(['restaurant', 'admin']), async (req, res) => {
  try {
    const restaurantId = await resolvePartnerRestaurantId(req);
    const { customer_name, customer_phone, arrival_time, status } = req.body;

    const whereClause = req.user.role === 'admin'
      ? "WHERE id = ?"
      : "WHERE id = ? AND restaurant_id = ?";
    const params = [
      customer_name || null,
      customer_phone !== undefined ? customer_phone : null,
      arrival_time || null,
      status || null,
      req.params.id
    ];
    if (req.user.role !== 'admin') params.push(restaurantId);

    await pool.query(
      `UPDATE reservations
       SET customer_name = COALESCE(?, customer_name),
           customer_phone = COALESCE(?, customer_phone),
           arrival_time = COALESCE(?, arrival_time),
           status = COALESCE(?, status)
       ${whereClause}`,
      params
    );

    res.json({ success: true, message: "Reservation details updated." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Partner Delete / Remove Booking
app.delete('/api/partner/reservations/:id', authenticateToken, requireRole(['restaurant', 'admin']), async (req, res) => {
  try {
    const restaurantId = await resolvePartnerRestaurantId(req);
    const whereClause = req.user.role === 'admin'
      ? "WHERE id = ?"
      : "WHERE id = ? AND restaurant_id = ?";
    const params = req.user.role === 'admin' ? [req.params.id] : [req.params.id, restaurantId];

    await pool.query(`DELETE FROM reservations ${whereClause}`, params);
    res.json({ success: true, message: "Reservation removed." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Legacy register fallback
app.post(['/api/restaurants/register', '/api/partners/register'], async (req, res) => {
  try {
    const { name, address, lat, lng, imageUrl, openingTime, closingTime, menuItems } = req.body;
    if (!name || !address) return res.status(400).json({ error: "Missing required fields" });

    const [restResult] = await pool.query(
      `INSERT INTO restaurants (name, lat, lng, address, image_url, opening_time, closing_time)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [name, parseFloat(lat) || 12.9716, parseFloat(lng) || 77.5946, address, imageUrl || '', openingTime || '09:00', closingTime || '22:00']
    );
    const restaurantId = restResult.insertId;

    const defaultTables = [
      [restaurantId, "T1", 2, 25, 30, 'AVAILABLE'],
      [restaurantId, "T2", 4, 75, 30, 'AVAILABLE'],
      [restaurantId, "T3", 4, 25, 70, 'AVAILABLE'],
      [restaurantId, "T4", 6, 75, 70, 'AVAILABLE']
    ];
    await pool.query(
      `INSERT INTO tables (restaurant_id, table_number, capacity, pos_x, pos_y, status) VALUES ?`,
      [defaultTables]
    );

    if (Array.isArray(menuItems) && menuItems.length > 0) {
      const menuRows = menuItems.map(item => [
        restaurantId,
        item.name,
        parseFloat(item.price),
        item.category || 'Main Course',
        item.description || '',
        item.imageUrl || ''
      ]);
      await pool.query(
        `INSERT INTO menu_items (restaurant_id, name, price, category, description, image_url) VALUES ?`,
        [menuRows]
      );
    }

    res.json({ success: true, restaurantId, message: `Restaurant '${name}' onboarded successfully!` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// ADMIN PORTAL ROUTES
// ============================================================================

app.get('/api/admin/overview', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const [restCount] = await pool.query("SELECT COUNT(*) AS total FROM restaurants");
    const [userCount] = await pool.query("SELECT COUNT(*) AS total FROM users");
    const [roleBreakdown] = await pool.query("SELECT role, COUNT(*) AS count FROM users GROUP BY role");
    const [bookingStats] = await pool.query(
      `SELECT COUNT(*) AS total_bookings,
              COALESCE(SUM(deposit_paid), 0) AS total_deposits
       FROM reservations`
    );

    res.json({
      restaurantsCount: restCount[0].total,
      usersCount: userCount[0].total,
      roleBreakdown,
      bookingsCount: bookingStats[0].total_bookings,
      depositsTotal: parseFloat(bookingStats[0].total_deposits.toFixed(2))
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/admin/restaurants', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const query = `
      SELECT r.*,
             u.id AS owner_user_id, u.name AS owner_name, u.email AS owner_email,
             (SELECT COUNT(*) FROM tables t WHERE t.restaurant_id = r.id) AS tables_count,
             (SELECT COUNT(*) FROM menu_items m WHERE m.restaurant_id = r.id) AS menu_count,
             (SELECT COUNT(*) FROM reservations res WHERE res.restaurant_id = r.id) AS bookings_count
      FROM restaurants r
      LEFT JOIN users u ON r.owner_id = u.id
      ORDER BY r.id DESC
    `;
    const [rows] = await pool.query(query);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/restaurants', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const { name, address, lat, lng, image_url, opening_time, closing_time, owner_id } = req.body;
    if (!name || !address) {
      return res.status(400).json({ error: "Restaurant name and address are required." });
    }

    const [result] = await pool.query(
      `INSERT INTO restaurants (name, address, lat, lng, image_url, opening_time, closing_time, owner_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name,
        address,
        parseFloat(lat) || 12.9716,
        parseFloat(lng) || 77.5946,
        image_url || 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=500',
        opening_time || '09:00',
        closing_time || '22:00',
        owner_id ? parseInt(owner_id, 10) : null
      ]
    );

    const restaurantId = result.insertId;

    const defaultTables = [
      [restaurantId, "T1", 2, 25, 30, 'AVAILABLE'],
      [restaurantId, "T2", 4, 75, 30, 'AVAILABLE'],
      [restaurantId, "T3", 4, 25, 70, 'AVAILABLE'],
      [restaurantId, "T4", 6, 75, 70, 'AVAILABLE']
    ];
    await pool.query(
      `INSERT INTO tables (restaurant_id, table_number, capacity, pos_x, pos_y, status) VALUES ?`,
      [defaultTables]
    );

    if (owner_id) {
      await pool.query('UPDATE users SET restaurant_id = ?, role = "restaurant" WHERE id = ?', [restaurantId, owner_id]);
    }

    res.json({ success: true, restaurantId, message: `Restaurant '${name}' created successfully.` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/admin/restaurants/:id', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const restaurantId = req.params.id;
    const { name, address, lat, lng, image_url, opening_time, closing_time, owner_id } = req.body;

    await pool.query(
      `UPDATE restaurants
       SET name = COALESCE(?, name),
           address = COALESCE(?, address),
           lat = COALESCE(?, lat),
           lng = COALESCE(?, lng),
           image_url = COALESCE(?, image_url),
           opening_time = COALESCE(?, opening_time),
           closing_time = COALESCE(?, closing_time),
           owner_id = ?
       WHERE id = ?`,
      [
        name,
        address,
        lat !== undefined ? parseFloat(lat) : null,
        lng !== undefined ? parseFloat(lng) : null,
        image_url,
        opening_time,
        closing_time,
        owner_id !== undefined ? (owner_id ? parseInt(owner_id, 10) : null) : null,
        restaurantId
      ]
    );

    if (owner_id) {
      await pool.query(
        "UPDATE users SET restaurant_id = ?, role = 'restaurant' WHERE id = ?",
        [restaurantId, owner_id]
      );
    }

    res.json({ success: true, message: "Restaurant details updated." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/admin/restaurants/:id', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const restaurantId = req.params.id;
    await pool.query("DELETE FROM restaurants WHERE id = ?", [restaurantId]);
    res.json({ success: true, message: "Restaurant deleted successfully." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/admin/users', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT u.id, u.name, u.email, u.role, u.phone, u.restaurant_id, u.created_at,
              r.name AS restaurant_name
       FROM users u
       LEFT JOIN restaurants r ON u.restaurant_id = r.id
       ORDER BY u.id DESC`
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/users', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const { name, email, password, role = 'customer', phone = '', restaurant_id = null } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: "Name, email and password are required." });
    }

    const cleanEmail = email.trim().toLowerCase();
    const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [cleanEmail]);
    if (existing.length > 0) {
      return res.status(409).json({ error: "Email already registered." });
    }

    const hash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      `INSERT INTO users (name, email, password_hash, role, phone, restaurant_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [name, cleanEmail, hash, role, phone, restaurant_id ? parseInt(restaurant_id, 10) : null]
    );

    res.json({ success: true, userId: result.insertId, message: `User ${name} created successfully.` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/admin/users/:id', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const userId = req.params.id;
    const { name, email, role, phone, restaurant_id, password } = req.body;

    const updates = [];
    const params = [];

    if (name) { updates.push('name = ?'); params.push(name); }
    if (email) { updates.push('email = ?'); params.push(email.trim().toLowerCase()); }
    if (role) { updates.push('role = ?'); params.push(role); }
    if (phone !== undefined) { updates.push('phone = ?'); params.push(phone); }
    if (restaurant_id !== undefined) {
      updates.push('restaurant_id = ?');
      params.push(restaurant_id ? parseInt(restaurant_id, 10) : null);
    }
    if (password && password.length >= 6) {
      const hash = await bcrypt.hash(password, 10);
      updates.push('password_hash = ?');
      params.push(hash);
    }

    if (updates.length === 0) return res.status(400).json({ error: "No fields to update." });

    params.push(userId);
    await pool.query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);

    res.json({ success: true, message: "User updated successfully." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/admin/users/:id', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const targetUserId = parseInt(req.params.id, 10);
    if (targetUserId === req.user.id) {
      return res.status(400).json({ error: "You cannot delete your own admin account." });
    }

    await pool.query("DELETE FROM users WHERE id = ?", [targetUserId]);
    res.json({ success: true, message: "User deleted successfully." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/admin/reservations', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const query = `
      SELECT r.*, res.name AS restaurant_name, t.table_number, u.name AS user_account_name
      FROM reservations r
      JOIN restaurants res ON r.restaurant_id = res.id
      JOIN tables t ON r.table_id = t.id
      LEFT JOIN users u ON r.user_id = u.id
      ORDER BY r.id DESC
    `;
    const [rows] = await pool.query(query);

    res.json(rows.map(r => ({
      ...r,
      order_items: typeof r.order_items_json === 'string'
        ? JSON.parse(r.order_items_json)
        : (r.order_items_json || [])
    })));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Fallback to SPA index.html
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public/index.html'));
});

// Start Server
const PORT = process.env.PORT || 3000;

async function startServer() {
  try {
    await initDB();
    app.listen(PORT, () => {
      console.log(`Tablemate Backend API running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error("Server startup failed:", err.message);
    process.exit(1);
  }
}

if (require.main === module) {
  startServer();
}

module.exports = { app, pool, initDB };
