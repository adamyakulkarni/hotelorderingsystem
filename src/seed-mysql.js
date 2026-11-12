// src/seed-mysql.js
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
require('dotenv').config({ override: true });

async function seedDatabase(pool, forceFresh = false) {
  let shouldClose = false;
  if (!pool) {
    shouldClose = true;
    pool = mysql.createPool({
      host: process.env.MYSQL_HOST || '127.0.0.1',
      user: process.env.MYSQL_USER || 'root',
      password: process.env.MYSQL_PASSWORD || 'root1234',
      database: process.env.MYSQL_DATABASE || 'tablemate',
      port: Number(process.env.MYSQL_PORT) || 3306,
      waitForConnections: true,
      connectionLimit: 10,
    });
  }

  const conn = await pool.getConnection();

  try {
    console.log("Setting up schema in MySQL...");

    // 1. Create restaurants table
    await conn.query(`
      CREATE TABLE IF NOT EXISTS restaurants (
        id INT AUTO_INCREMENT PRIMARY KEY,
        owner_id INT NULL,
        name VARCHAR(255) NOT NULL,
        address TEXT NOT NULL,
        lat DOUBLE NOT NULL,
        lng DOUBLE NOT NULL,
        image_url TEXT,
        opening_time VARCHAR(10) DEFAULT '09:00',
        closing_time VARCHAR(10) DEFAULT '22:00',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB;
    `);

    // 2. Create users table
    await conn.query(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        role VARCHAR(50) NOT NULL DEFAULT 'customer',
        restaurant_id INT NULL,
        phone VARCHAR(50) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX (restaurant_id),
        FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE SET NULL
      ) ENGINE=InnoDB;
    `);

    try {
      await conn.query(`
        ALTER TABLE restaurants
        ADD CONSTRAINT fk_restaurant_owner
        FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE SET NULL;
      `);
    } catch (_) {}

    // 3. Create tables table
    await conn.query(`
      CREATE TABLE IF NOT EXISTS tables (
        id INT AUTO_INCREMENT PRIMARY KEY,
        restaurant_id INT NOT NULL,
        table_number VARCHAR(50) NOT NULL,
        capacity INT NOT NULL DEFAULT 4,
        pos_x DOUBLE NOT NULL DEFAULT 20,
        pos_y DOUBLE NOT NULL DEFAULT 20,
        status VARCHAR(20) NOT NULL DEFAULT 'AVAILABLE',
        FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);

    // 4. Create menu_items table
    await conn.query(`
      CREATE TABLE IF NOT EXISTS menu_items (
        id INT AUTO_INCREMENT PRIMARY KEY,
        restaurant_id INT NOT NULL,
        name VARCHAR(255) NOT NULL,
        price DOUBLE NOT NULL,
        category VARCHAR(100) DEFAULT 'Main Course',
        description TEXT,
        image_url TEXT,
        FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);

    // 5. Create reservations table
    await conn.query(`
      CREATE TABLE IF NOT EXISTS reservations (
        id INT AUTO_INCREMENT PRIMARY KEY,
        restaurant_id INT NOT NULL,
        table_id INT NOT NULL,
        user_id INT NULL,
        customer_name VARCHAR(255) NOT NULL,
        customer_email VARCHAR(255) NULL,
        customer_phone VARCHAR(50) NULL,
        arrival_time VARCHAR(100) NOT NULL,
        deposit_paid DOUBLE NOT NULL,
        order_items_json JSON,
        status VARCHAR(20) NOT NULL DEFAULT 'CONFIRMED',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE,
        FOREIGN KEY (table_id) REFERENCES tables(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
      ) ENGINE=InnoDB;
    `);

    // Check if we should reseed with Bengaluru restaurants
    const [existingToit] = await conn.query("SELECT id FROM restaurants WHERE name LIKE '%Toit%'");
    const [restCount] = await conn.query('SELECT COUNT(*) AS count FROM restaurants');

    if (forceFresh || restCount[0].count === 0 || existingToit.length === 0) {
      console.log("Seeding authentic Bengaluru restaurants & dishes...");

      // Clear existing records to ensure clean Bengaluru venues
      await conn.query("SET FOREIGN_KEY_CHECKS = 0;");
      await conn.query("TRUNCATE TABLE reservations;");
      await conn.query("TRUNCATE TABLE menu_items;");
      await conn.query("TRUNCATE TABLE tables;");
      await conn.query("TRUNCATE TABLE restaurants;");
      await conn.query("TRUNCATE TABLE users;");
      await conn.query("SET FOREIGN_KEY_CHECKS = 1;");

      const restaurants = [
        // 1. Toit Brewpub (Indiranagar)
        [
          "Toit Brewpub",
          "298, 100 Feet Road, Near KFC Signal, Indiranagar, Bengaluru",
          12.9793,
          77.6406,
          "https://images.unsplash.com/photo-1514933651103-005eec06c04b?w=600",
          "12:00",
          "23:30"
        ],
        // 2. Meghana Foods (Koramangala)
        [
          "Meghana Foods",
          "124, 1st Cross, 5th Block, KHB Colony, Koramangala, Bengaluru",
          12.9345,
          77.6189,
          "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=600",
          "11:30",
          "23:00"
        ],
        // 3. Truffles (St. Marks Road)
        [
          "Truffles",
          "22, St. Marks Road, Shanthala Nagar, Ashok Nagar, Bengaluru",
          12.9719,
          77.6010,
          "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600",
          "11:00",
          "23:00"
        ],
        // 4. CTR - Shri Sagar (Malleshwaram)
        [
          "CTR (Shri Sagar)",
          "7th Cross Road, Margosa Road, Malleshwaram, Bengaluru",
          13.0031,
          77.5694,
          "https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=600",
          "07:30",
          "21:30"
        ],
        // 5. Nagarjuna Restaurant (Residency Road)
        [
          "Nagarjuna Restaurant",
          "44/1, Residency Road, Shanthala Nagar, Richmond Town, Bengaluru",
          12.9698,
          77.6054,
          "https://images.unsplash.com/photo-1610057099443-fde8c4d50f91?w=600",
          "12:00",
          "22:45"
        ],
        // 6. Vidyarthi Bhavan (Basavanagudi)
        [
          "Vidyarthi Bhavan",
          "32, Gandhi Bazaar Main Road, Basavanagudi, Bengaluru",
          12.9427,
          77.5739,
          "https://images.unsplash.com/photo-1610192244261-3f33de3f55e4?w=600",
          "06:30",
          "20:30"
        ]
      ];

      for (const r of restaurants) {
        await conn.query(
          `INSERT INTO restaurants (name, address, lat, lng, image_url, opening_time, closing_time)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          r
        );
      }

      console.log("Seeding floorplan tables...");
      // Tables across the 6 restaurants
      const allTables = [
        // 1. Toit (ID: 1)
        [1, "T1", 2, 20, 25, 'AVAILABLE'],
        [1, "T2", 2, 20, 75, 'AVAILABLE'],
        [1, "T3", 4, 50, 25, 'AVAILABLE'],
        [1, "T4", 4, 50, 75, 'AVAILABLE'],
        [1, "T5", 6, 80, 50, 'AVAILABLE'],

        // 2. Meghana Foods (ID: 2)
        [2, "T1", 2, 25, 30, 'AVAILABLE'],
        [2, "T2", 4, 75, 30, 'AVAILABLE'],
        [2, "T3", 4, 25, 70, 'AVAILABLE'],
        [2, "T4", 6, 75, 70, 'AVAILABLE'],
        [2, "T5", 8, 50, 50, 'AVAILABLE'],

        // 3. Truffles (ID: 3)
        [3, "T1", 2, 25, 25, 'AVAILABLE'],
        [3, "T2", 4, 75, 25, 'AVAILABLE'],
        [3, "T3", 4, 25, 75, 'AVAILABLE'],
        [3, "T4", 4, 75, 75, 'AVAILABLE'],

        // 4. CTR (ID: 4)
        [4, "T1", 2, 20, 30, 'AVAILABLE'],
        [4, "T2", 4, 50, 30, 'AVAILABLE'],
        [4, "T3", 4, 80, 30, 'AVAILABLE'],
        [4, "T4", 6, 50, 70, 'AVAILABLE'],

        // 5. Nagarjuna (ID: 5)
        [5, "T1", 2, 25, 30, 'AVAILABLE'],
        [5, "T2", 4, 75, 30, 'AVAILABLE'],
        [5, "T3", 6, 25, 70, 'AVAILABLE'],
        [5, "T4", 8, 75, 70, 'AVAILABLE'],

        // 6. Vidyarthi Bhavan (ID: 6)
        [6, "T1", 2, 25, 25, 'AVAILABLE'],
        [6, "T2", 4, 75, 25, 'AVAILABLE'],
        [6, "T3", 4, 25, 75, 'AVAILABLE'],
        [6, "T4", 4, 75, 75, 'AVAILABLE']
      ];

      await conn.query(
        `INSERT INTO tables (restaurant_id, table_number, capacity, pos_x, pos_y, status) VALUES ?`,
        [allTables]
      );

      console.log("Seeding authentic Bengaluru dishes...");
      const menu = [
        // 1. Toit Brewpub (ID: 1)
        [1, "Tin Man Fiery Chicken Wings", 395, "Appetizers", "Signature crispy wings tossed in homemade smoky spicy bird's eye chili glaze", "https://images.unsplash.com/photo-1567620832903-9fc6debc209f?w=500"],
        [1, "Loaded Cheesy Nachos", 345, "Appetizers", "Crisp tortillas with cheddar melt, jalapeños, refried beans, and pico de gallo", "https://images.unsplash.com/photo-1513456852971-30c0b8199d4d?w=500"],
        [1, "Classic Wood-Fired Margherita Pizza", 495, "Main Course", "Hand-stretched crust with San Marzano sauce, fresh mozzarella, and aromatic basil", "https://images.unsplash.com/photo-1604382355076-af4b0eb60143?w=500"],
        [1, "Smoked BBQ Pork Ribs", 685, "Main Course", "Slow cooked tender ribs glazed with house beer-infused BBQ marinade", "https://images.unsplash.com/photo-1544025162-d76694265947?w=500"],
        [1, "Warm Gooey Apple Crumble", 325, "Desserts", "Spiced Himachal apples baked under cinnamon crumble with vanilla bean scoop", "https://images.unsplash.com/photo-1588195538326-c5b1e9f80a1b?w=500"],
        [1, "Tint-in-Toit Wheat Craft Brew", 295, "Beverages", "Refreshing classic Belgian wheat beer with subtle notes of coriander and orange peel", "https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5?w=500"],

        // 2. Meghana Foods (ID: 2)
        [2, "Crispy Chicken 65 (Boneless)", 340, "Appetizers", "Iconic spicy deep-fried chicken cubes tempered with curry leaves and green chilies", "https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?w=500"],
        [2, "Andhra Chilli Chicken", 330, "Appetizers", "Tender chicken cooked dry with green chillies, onions, and fiery Andhra spices", "https://images.unsplash.com/photo-1565557623262-b51c2513a641?w=500"],
        [2, "Meghana Special Chicken Biryani", 360, "Main Course", "Bengaluru's legendary dum biryani layered with aromatic seeraga samba rice and boneless chicken", "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=500"],
        [2, "Meghana Paneer Biryani", 310, "Main Course", "Fragrant saffron rice layered with marinated soft cottage cheese and fried onions", "https://images.unsplash.com/photo-1589302168068-964664d93dc0?w=500"],
        [2, "Warm Gulab Jamun (2 pcs)", 120, "Desserts", "Soft golden milk dumplings soaked in cardamom rose syrup", "https://images.unsplash.com/photo-1593701461250-d7b22dfd3a77?w=500"],
        [2, "Chilled Masala Buttermilk", 60, "Beverages", "Refreshing churned curd with crushed ginger, green chilli, and coriander", "https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?w=500"],

        // 3. Truffles (ID: 3)
        [3, "Peri Peri French Fries", 170, "Appetizers", "Golden crisp french fries dusted generously with zesty African peri peri spice", "https://images.unsplash.com/photo-1576107232684-1279f3908594?w=500"],
        [3, "All American Cheese Burger", 280, "Main Course", "Legendary grilled patty topped with melted cheddar cheese, gherkins, and secret mustard relish", "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=500"],
        [3, "Tandoori Chicken Burger", 295, "Main Course", "Smoky roasted chicken fillet with mint mayo and crisp iceberg lettuce", "https://images.unsplash.com/photo-1550547660-d9450f859349?w=500"],
        [3, "Creamy Alfredo Pasta", 290, "Main Course", "Penne tossed in rich garlic parmesan cream sauce with grilled mushrooms", "https://images.unsplash.com/photo-1612874742237-6526221588e3?w=500"],
        [3, "Dutch Truffle Chocolate Cake", 180, "Desserts", "Decadent dark chocolate ganache layered with moist sponge", "https://images.unsplash.com/photo-1606313564200-e75d5e30476c?w=500"],
        [3, "Ferrero Rocher Thick Shake", 240, "Beverages", "Blended rich hazelnut chocolate shake topped with crushed waffle and whipped cream", "https://images.unsplash.com/photo-1572490122747-3968b75cc699?w=500"],

        // 4. CTR - Shri Sagar (ID: 4)
        [4, "Mangalore Bajji (4 pcs)", 70, "Appetizers", "Golden crispy fried maida fritters served piping hot with coconut chutney", "https://images.unsplash.com/photo-1601050690597-df0568f70950?w=500"],
        [4, "Famous Benne Masala Dosa", 110, "Main Course", "Iconic Malleshwaram crispy golden dosa roasted in pure white butter with spiced potato filling", "https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=500"],
        [4, "Steamed Idli Vada Combo", 90, "Main Course", "Two fluffy steamed rice cakes and a crispy medu vada with hot lentil sambar", "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=500"],
        [4, "Poori with Potato Saagu", 85, "Main Course", "Fluffy puffed whole wheat breads with traditional mild spiced vegetable saagu", "https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?w=500"],
        [4, "Ghee Kesari Bath", 65, "Desserts", "Aromatic semolina sweet infused with pure saffron, ghee, roasted cashews and raisins", "https://images.unsplash.com/photo-1593701461250-d7b22dfd3a77?w=500"],
        [4, "Traditional Filter Coffee", 45, "Beverages", "Authentic strong decoction South Indian coffee frothed in a brass tumbler", "https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=500"],

        // 5. Nagarjuna Restaurant (ID: 5)
        [5, "Nagarjuna Signature Roast Chicken", 360, "Appetizers", "Tender chicken pieces pan-roasted dry with shallots, crushed peppercorns and curry leaves", "https://images.unsplash.com/photo-1565557623262-b51c2513a641?w=500"],
        [5, "Chilly Paneer Andhra Style", 280, "Appetizers", "Cubes of cottage cheese tossed in spicy and tangy green chilli reduction", "https://images.unsplash.com/photo-1589302168068-964664d93dc0?w=500"],
        [5, "Authentic Andhra Meals Thali", 340, "Main Course", "Unlimited rice with Gongura pickle, gunpowder podi, pure ghee, pappu, sambar, rasam, and curd", "https://images.unsplash.com/photo-1610057099443-fde8c4d50f91?w=500"],
        [5, "Guntur Mutton Curry", 460, "Main Course", "Slow cooked tender mutton simmered in fiery red chilli gravy from Guntur", "https://images.unsplash.com/photo-1544025162-d76694265947?w=500"],
        [5, "Paan Flavoured Kulfi", 140, "Desserts", "Traditional dense frozen dairy dessert infused with sweet betel leaf and gulkand", "https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=500"],
        [5, "Spicy Andhra Chaas", 70, "Beverages", "Chilled spiced buttermilk with tempered mustard seeds and coriander", "https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?w=500"],

        // 6. Vidyarthi Bhavan (ID: 6)
        [6, "Crispy Rava Vada (2 pcs)", 65, "Appetizers", "Crunchy semolina donut fritters flavored with ginger, crushed pepper, and curry leaves", "https://images.unsplash.com/photo-1601050690597-df0568f70950?w=500"],
        [6, "Legendary VB Crispy Butter Masala Dosa", 105, "Main Course", "Basavanagudi's 80-year-old heritage thick, golden-brown crust dosa with rich potato bhaji", "https://images.unsplash.com/photo-1610192244261-3f33de3f55e4?w=500"],
        [6, "Khara Bath (Traditional Upma)", 60, "Main Course", "Savory roasted rava cooked with fresh vegetables, mustard, and fragrant spices", "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=500"],
        [6, "Pineapple Kesari Bath", 70, "Desserts", "Sweet semolina pudding enriched with juicy chunks of fresh pineapple and ghee", "https://images.unsplash.com/photo-1593701461250-d7b22dfd3a77?w=500"],
        [6, "Heritage Degree Filter Kaapi", 40, "Beverages", "Piped hot, freshly brewed South Indian chicory-blend coffee with frothy milk", "https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=500"]
      ];

      await conn.query(
        `INSERT INTO menu_items (restaurant_id, name, price, category, description, image_url) VALUES ?`,
        [menu]
      );

      console.log("Seeding user accounts...");
      const adminPass = await bcrypt.hash("admin123", 10);
      const partnerPass = await bcrypt.hash("partner123", 10);
      const userPass = await bcrypt.hash("user123", 10);

      // 1. Admin
      await conn.query(
        `INSERT INTO users (name, email, password_hash, role, phone)
         VALUES (?, ?, ?, ?, ?)`,
        ["System Administrator", "admin@tablemate.com", adminPass, "admin", "+91 99000 11223"]
      );

      // 2. Toit Brewpub Partner (ID: 1)
      const [toitUser] = await conn.query(
        `INSERT INTO users (name, email, password_hash, role, restaurant_id, phone)
         VALUES (?, ?, ?, ?, 1, ?)`,
        ["Mukesh Sharma (Toit Manager)", "toit@tablemate.com", partnerPass, "restaurant", "+91 98888 11111"]
      );
      await conn.query('UPDATE restaurants SET owner_id = ? WHERE id = 1', [toitUser.insertId]);

      // 3. Meghana Foods Partner (ID: 2)
      const [meghanaUser] = await conn.query(
        `INSERT INTO users (name, email, password_hash, role, restaurant_id, phone)
         VALUES (?, ?, ?, ?, 2, ?)`,
        ["Ramesh Babu (Meghana Foods)", "meghana@tablemate.com", partnerPass, "restaurant", "+91 98888 22222"]
      );
      await conn.query('UPDATE restaurants SET owner_id = ? WHERE id = 2', [meghanaUser.insertId]);

      // 4. Truffles Partner (ID: 3)
      const [trufflesUser] = await conn.query(
        `INSERT INTO users (name, email, password_hash, role, restaurant_id, phone)
         VALUES (?, ?, ?, ?, 3, ?)`,
        ["Avinash Kamath (Truffles)", "truffles@tablemate.com", partnerPass, "restaurant", "+91 98888 33333"]
      );
      await conn.query('UPDATE restaurants SET owner_id = ? WHERE id = 3', [trufflesUser.insertId]);

      // 5. Customer
      await conn.query(
        `INSERT INTO users (name, email, password_hash, role, phone)
         VALUES (?, ?, ?, ?, ?)`,
        ["Aarav Sharma", "aarav@tablemate.com", userPass, "customer", "+91 98450 12345"]
      );

      console.log("Bengaluru Restaurants & Accounts seeded successfully:");
      console.log("  1. Toit Brewpub (Indiranagar)           - Partner: toit@tablemate.com");
      console.log("  2. Meghana Foods (Koramangala)          - Partner: meghana@tablemate.com");
      console.log("  3. Truffles (St. Marks Road)            - Partner: truffles@tablemate.com");
      console.log("  4. CTR Shri Sagar (Malleshwaram)");
      console.log("  5. Nagarjuna Restaurant (Residency Road)");
      console.log("  6. Vidyarthi Bhavan (Basavanagudi)");
      console.log("  All Partner passwords: partner123");
      console.log("  Admin: admin@tablemate.com / admin123");
    }

    console.log("Database schema & Bengaluru restaurants verified.");
  } finally {
    conn.release();
    if (shouldClose) await pool.end();
  }
}

if (require.main === module) {
  const force = process.argv.includes('--fresh') || process.argv.includes('-f') || true;
  seedDatabase(null, force)
    .then(() => process.exit(0))
    .catch(err => {
      console.error("Seeding failed:", err);
      process.exit(1);
    });
}

module.exports = { seedDatabase };
