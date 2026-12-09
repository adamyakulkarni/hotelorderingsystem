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

    // Check if we should reseed with Basavanagudi & Bengaluru South Indian restaurants
    const [existingBrahmins] = await conn.query("SELECT id FROM restaurants WHERE name LIKE '%Brahmin%'");
    const [existingNonSouth] = await conn.query("SELECT id FROM restaurants WHERE name LIKE '%Toit%' OR name LIKE '%Truffles%'");
    const [restCount] = await conn.query('SELECT COUNT(*) AS count FROM restaurants');

    if (forceFresh || restCount[0].count === 0 || existingBrahmins.length === 0 || existingNonSouth.length > 0) {
      console.log("Seeding authentic South Indian restaurants in Basavanagudi & surrounding Bengaluru...");

      // Clear existing records to ensure clean South Indian venues
      await conn.query("SET FOREIGN_KEY_CHECKS = 0;");
      await conn.query("TRUNCATE TABLE reservations;");
      await conn.query("TRUNCATE TABLE menu_items;");
      await conn.query("TRUNCATE TABLE tables;");
      await conn.query("TRUNCATE TABLE restaurants;");
      await conn.query("TRUNCATE TABLE users;");
      await conn.query("SET FOREIGN_KEY_CHECKS = 1;");

      const restaurants = [
        // --- Basavanagudi & Immediate Vicinity ---
        // 1. Vidyarthi Bhavan (Gandhi Bazaar, Basavanagudi)
        [
          "Vidyarthi Bhavan",
          "32, Gandhi Bazaar Main Road, Basavanagudi, Bengaluru",
          12.9450,
          77.5714,
          "https://images.unsplash.com/photo-1610192244261-3f33de3f55e4?w=600",
          "06:30",
          "20:30"
        ],
        // 2. Brahmin's Coffee Bar (Shankarapura, Basavanagudi)
        [
          "Brahmin's Coffee Bar",
          "Ranga Rao Road, Near Shankar Mutt, Shankarapura, Basavanagudi, Bengaluru",
          12.9539,
          77.5687,
          "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=600",
          "06:00",
          "19:00"
        ],
        // 3. Hotel Dwaraka (NR Colony, Basavanagudi)
        [
          "Hotel Dwaraka",
          "64, 1st Cross, NR Colony, Basavanagudi, Bengaluru",
          12.9372,
          77.5675,
          "https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=600",
          "07:00",
          "21:30"
        ],
        // 4. Upahara Darshini (DVG Road, Basavanagudi)
        [
          "Upahara Darshini",
          "128, DVG Road, Netkallappa Circle, Basavanagudi, Bengaluru",
          12.9415,
          77.5720,
          "https://images.unsplash.com/photo-1630383249896-424e482df921?w=600",
          "07:00",
          "22:00"
        ],
        // 5. Kamat Bugle Rock (Bull Temple Circle, Basavanagudi)
        [
          "Kamat Bugle Rock",
          "Bugle Rock Road, Bull Temple Circle, Basavanagudi, Bengaluru",
          12.9418,
          77.5689,
          "https://images.unsplash.com/photo-1610057099443-fde8c4d50f91?w=600",
          "07:30",
          "22:30"
        ],
        // 6. SLV Corner Restaurant (Vanivilas Road, Basavanagudi)
        [
          "SLV Corner Restaurant",
          "40, Vanivilas Road, Basavanagudi, Bengaluru",
          12.9482,
          77.5772,
          "https://images.unsplash.com/photo-1601050690597-df0568f70950?w=600",
          "07:00",
          "22:00"
        ],

        // --- Surrounding Areas in Bengaluru ---
        // 7. MTR - Mavalli Tiffin Rooms (Lalbagh Road, Mavalli)
        [
          "MTR (Mavalli Tiffin Rooms)",
          "14, Lalbagh Road, Mavalli, Bengaluru",
          12.9552,
          77.5855,
          "https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=600",
          "06:30",
          "21:00"
        ],
        // 8. Taaza Thindi (Jayanagar 4th T Block)
        [
          "Taaza Thindi",
          "1004, 26th Main Road, 4th T Block, Jayanagar, Bengaluru",
          12.9249,
          77.5936,
          "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=600",
          "07:00",
          "21:30"
        ],
        // 9. CTR - Shri Sagar (Malleshwaram)
        [
          "CTR (Shri Sagar)",
          "7th Cross Road, Margosa Road, Malleshwaram, Bengaluru",
          13.0031,
          77.5694,
          "https://images.unsplash.com/photo-1610192244261-3f33de3f55e4?w=600",
          "07:30",
          "21:30"
        ],
        // 10. Nagarjuna Restaurant (Residency Road - Andhra South Indian Meals)
        [
          "Nagarjuna Restaurant",
          "44/1, Residency Road, Ashok Nagar, Bengaluru",
          12.9698,
          77.6054,
          "https://images.unsplash.com/photo-1610057099443-fde8c4d50f91?w=600",
          "12:00",
          "22:45"
        ],
        // 11. The Rameshwaram Cafe (Indiranagar)
        [
          "The Rameshwaram Cafe",
          "2984, 12th Main Road, HAL 2nd Stage, Indiranagar, Bengaluru",
          12.9718,
          77.6412,
          "https://images.unsplash.com/photo-1630383249896-424e482df921?w=600",
          "06:30",
          "23:30"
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
      // Tables across the 11 South Indian restaurants
      const allTables = [
        // 1. Vidyarthi Bhavan (ID: 1)
        [1, "T1", 2, 25, 25, 'AVAILABLE'],
        [1, "T2", 4, 75, 25, 'AVAILABLE'],
        [1, "T3", 4, 25, 75, 'AVAILABLE'],
        [1, "T4", 4, 75, 75, 'AVAILABLE'],

        // 2. Brahmin's Coffee Bar (ID: 2)
        [2, "T1", 2, 20, 30, 'AVAILABLE'],
        [2, "T2", 2, 50, 30, 'AVAILABLE'],
        [2, "T3", 4, 80, 30, 'AVAILABLE'],
        [2, "T4", 4, 50, 75, 'AVAILABLE'],

        // 3. Hotel Dwaraka (ID: 3)
        [3, "T1", 2, 25, 25, 'AVAILABLE'],
        [3, "T2", 4, 75, 25, 'AVAILABLE'],
        [3, "T3", 4, 25, 75, 'AVAILABLE'],
        [3, "T4", 6, 75, 75, 'AVAILABLE'],

        // 4. Upahara Darshini (ID: 4)
        [4, "T1", 2, 20, 30, 'AVAILABLE'],
        [4, "T2", 4, 50, 30, 'AVAILABLE'],
        [4, "T3", 4, 80, 30, 'AVAILABLE'],
        [4, "T4", 6, 50, 75, 'AVAILABLE'],

        // 5. Kamat Bugle Rock (ID: 5)
        [5, "T1", 2, 20, 25, 'AVAILABLE'],
        [5, "T2", 4, 50, 25, 'AVAILABLE'],
        [5, "T3", 4, 25, 75, 'AVAILABLE'],
        [5, "T4", 6, 75, 75, 'AVAILABLE'],
        [5, "T5", 8, 80, 30, 'AVAILABLE'],

        // 6. SLV Corner Restaurant (ID: 6)
        [6, "T1", 2, 25, 30, 'AVAILABLE'],
        [6, "T2", 4, 75, 30, 'AVAILABLE'],
        [6, "T3", 4, 25, 70, 'AVAILABLE'],
        [6, "T4", 4, 75, 70, 'AVAILABLE'],

        // 7. MTR - Mavalli Tiffin Rooms (ID: 7)
        [7, "T1", 2, 20, 25, 'AVAILABLE'],
        [7, "T2", 4, 50, 25, 'AVAILABLE'],
        [7, "T3", 4, 20, 75, 'AVAILABLE'],
        [7, "T4", 6, 55, 75, 'AVAILABLE'],
        [7, "T5", 8, 82, 50, 'AVAILABLE'],

        // 8. Taaza Thindi (ID: 8)
        [8, "T1", 2, 25, 25, 'AVAILABLE'],
        [8, "T2", 2, 75, 25, 'AVAILABLE'],
        [8, "T3", 4, 25, 75, 'AVAILABLE'],
        [8, "T4", 4, 75, 75, 'AVAILABLE'],

        // 9. CTR - Shri Sagar (ID: 9)
        [9, "T1", 2, 20, 30, 'AVAILABLE'],
        [9, "T2", 4, 50, 30, 'AVAILABLE'],
        [9, "T3", 4, 80, 30, 'AVAILABLE'],
        [9, "T4", 6, 50, 70, 'AVAILABLE'],

        // 10. Nagarjuna Restaurant (ID: 10)
        [10, "T1", 2, 25, 30, 'AVAILABLE'],
        [10, "T2", 4, 75, 30, 'AVAILABLE'],
        [10, "T3", 6, 25, 70, 'AVAILABLE'],
        [10, "T4", 8, 75, 70, 'AVAILABLE'],

        // 11. The Rameshwaram Cafe (ID: 11)
        [11, "T1", 2, 20, 25, 'AVAILABLE'],
        [11, "T2", 4, 50, 25, 'AVAILABLE'],
        [11, "T3", 4, 80, 25, 'AVAILABLE'],
        [11, "T4", 4, 35, 75, 'AVAILABLE'],
        [11, "T5", 6, 70, 75, 'AVAILABLE']
      ];

      await conn.query(
        `INSERT INTO tables (restaurant_id, table_number, capacity, pos_x, pos_y, status) VALUES ?`,
        [allTables]
      );

      console.log("Seeding authentic South Indian dishes...");
      const menu = [
        // 1. Vidyarthi Bhavan (ID: 1)
        [1, "Crispy Rava Vada (2 pcs)", 65, "Appetizers", "Crunchy semolina donut fritters flavored with ginger, crushed pepper, and curry leaves", "https://images.unsplash.com/photo-1601050690597-df0568f70950?w=500"],
        [1, "Legendary VB Crispy Butter Masala Dosa", 105, "Main Course", "Basavanagudi's 80-year-old heritage thick, golden-brown crust dosa with rich potato bhaji", "https://images.unsplash.com/photo-1610192244261-3f33de3f55e4?w=500"],
        [1, "Khara Bath (Traditional Upma)", 60, "Main Course", "Savory roasted rava cooked with fresh vegetables, mustard, and fragrant spices", "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=500"],
        [1, "Poori Saagu", 90, "Main Course", "Fluffy golden whole-wheat pooris served with classic Bengaluru mixed vegetable saagu", "https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?w=500"],
        [1, "Pineapple Kesari Bath", 70, "Desserts", "Sweet semolina pudding enriched with juicy chunks of fresh pineapple and pure ghee", "https://images.unsplash.com/photo-1593701461250-d7b22dfd3a77?w=500"],
        [1, "Heritage Degree Filter Kaapi", 40, "Beverages", "Piping hot, freshly brewed South Indian chicory-blend coffee with frothy milk", "https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=500"],

        // 2. Brahmin's Coffee Bar (ID: 2)
        [2, "Crispy Uddina Vada", 35, "Appetizers", "Golden fried black-gram lentil doughnut crispy outside and fluffy inside with signature chutney", "https://images.unsplash.com/photo-1601050690597-df0568f70950?w=500"],
        [2, "Idli Vada Dip Combo", 70, "Main Course", "Two pillowy steamed rice idlis and a crisp vada served with Shankarapura's iconic coconut chutney", "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=500"],
        [2, "Vangi Bath & Khara Bath", 65, "Main Course", "Classic aromatic brinjal spiced rice or savory semolina upma tempered with curry leaves", "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=500"],
        [2, "Ghee Kesari Bath", 50, "Desserts", "Melt-in-mouth saffron and pure ghee semolina sweet topped with roasted cashews", "https://images.unsplash.com/photo-1593701461250-d7b22dfd3a77?w=500"],
        [2, "Classic Brass Tumbler Filter Coffee", 35, "Beverages", "Strong, frothy traditional South Indian filter coffee served piping hot", "https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=500"],

        // 3. Hotel Dwaraka (ID: 3)
        [3, "Goli Baje (Mangalore Bajji)", 60, "Appetizers", "Warm, fluffy spiced maida fritters served with fresh coconut-green chilli chutney", "https://images.unsplash.com/photo-1601050690597-df0568f70950?w=500"],
        [3, "Dwaraka Special Khali Dosa", 85, "Main Course", "NR Colony favorite — soft, spongy set-style dosa served in pairs with sagu and chutney", "https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=500"],
        [3, "Crisp Onion Masala Dosa", 100, "Main Course", "Golden roasted dosa stuffed with caramelized onions and spiced potato palya", "https://images.unsplash.com/photo-1610192244261-3f33de3f55e4?w=500"],
        [3, "Bisi Bele Bath", 80, "Main Course", "Hearty Karnataka-style hot lentil rice simmered with vegetables, tamarind, and ghee", "https://images.unsplash.com/photo-1589302168068-964664d93dc0?w=500"],
        [3, "Ghee Mysore Pak", 65, "Desserts", "Rich, porous gram-flour fudge prepared in generous pure cow ghee", "https://images.unsplash.com/photo-1593701461250-d7b22dfd3a77?w=500"],
        [3, "Badam Milk (Hot / Cold)", 60, "Beverages", "Slow-simmered saffron almond milk topped with pistachio slivers", "https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?w=500"],

        // 4. Upahara Darshini (ID: 4)
        [4, "Maddur Vada (2 pcs)", 55, "Appetizers", "Crunchy Karnataka specialty onion-semolina patties fried to golden perfection", "https://images.unsplash.com/photo-1601050690597-df0568f70950?w=500"],
        [4, "Ghee Roast Plain Dosa", 95, "Main Course", "Paper-thin crisp golden crepe generously brushed with pure aromatic ghee", "https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=500"],
        [4, "Thatte Idli with Pudi & Ghee", 75, "Main Course", "Large plate-sized steamed idli dusted with spicy gun-powder podi and melted ghee", "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=500"],
        [4, "South Indian Executive Meals", 145, "Main Course", "Wholesome platter with steamed rice, sambar, rasam, two curries, chapathi, curd, and sweet", "https://images.unsplash.com/photo-1610057099443-fde8c4d50f91?w=500"],
        [4, "Rava Kesari", 55, "Desserts", "Warm cardamom-scented semolina dessert garnished with cashews and raisins", "https://images.unsplash.com/photo-1593701461250-d7b22dfd3a77?w=500"],
        [4, "Masala Buttermilk (Majjige)", 40, "Beverages", "Cooling spiced buttermilk tempered with curry leaves, ginger, and coriander", "https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?w=500"],

        // 5. Kamat Bugle Rock (ID: 5)
        [5, "Sabudana Vada & Mirchi Bajji", 85, "Appetizers", "Crisp sago fritters and spiced green chilli bajji served hot with chutney", "https://images.unsplash.com/photo-1601050690597-df0568f70950?w=500"],
        [5, "North Karnataka Jolada Rotti Meal", 220, "Main Course", "Authentic jowar bhakri served with enne-gai stuffed brinjal, jhunka, shenga chutney, and rice", "https://images.unsplash.com/photo-1610057099443-fde8c4d50f91?w=500"],
        [5, "Traditional Banana Leaf Oota", 240, "Main Course", "Full festive Karnataka vegetarian feast served on fresh plantain leaf with payasa and kosambari", "https://images.unsplash.com/photo-1610057099443-fde8c4d50f91?w=500"],
        [5, "Akki Rotti with Chutney", 110, "Main Course", "Traditional Karnataka rice-flour flatbread griddled with onions, dill leaves, and jeera", "https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=500"],
        [5, "Obbattu (Holige) with Ghee", 80, "Desserts", "Sweet lentil-jaggery stuffed flatbread served warm with a generous drizzle of pure ghee", "https://images.unsplash.com/photo-1593701461250-d7b22dfd3a77?w=500"],
        [5, "Kokum Sherbet", 55, "Beverages", "Tangy coastal South Indian kokum cooler spiced with roasted cumin", "https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?w=500"],

        // 6. SLV Corner Restaurant (ID: 6)
        [6, "Masala Bonda (3 pcs)", 55, "Appetizers", "Crisp golden potato-stuffed gram flour fritters with tangy tamarind chutney", "https://images.unsplash.com/photo-1601050690597-df0568f70950?w=500"],
        [6, "Rava Masala Dosa", 100, "Main Course", "Lacy crispy semolina crepe studded with peppercorns, cashews, and masala potato", "https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=500"],
        [6, "Chow Chow Bath", 80, "Main Course", "Classic Basavanagudi breakfast duo of spicy Khara Bath paired with sweet Kesari Bath", "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=500"],
        [6, "Curd Vada (Mosaru Vade)", 70, "Main Course", "Soft lentil vada soaked in tempered creamy spiced yogurt and topped with boondi", "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=500"],
        [6, "Vermicelli Payasam", 65, "Desserts", "Chilled or warm milk kheer with roasted vermicelli, cardamom, and golden raisins", "https://images.unsplash.com/photo-1593701461250-d7b22dfd3a77?w=500"],
        [6, "Strong South Indian Filter Coffee", 35, "Beverages", "Freshly decoction-brewed Chickmagalur roast coffee with frothed milk", "https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=500"],

        // 7. MTR - Mavalli Tiffin Rooms (ID: 7)
        [7, "MTR Heritage Rava Idli", 95, "Appetizers", "World-famous steamed semolina idli invented at MTR, garnished with cashews and served with saagu", "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=500"],
        [7, "MTR Pure Ghee Masala Dosa", 145, "Main Course", "Thick, crisp golden dosa roasted in Nandini pure ghee with classic potato palya and red chutney", "https://images.unsplash.com/photo-1610192244261-3f33de3f55e4?w=500"],
        [7, "Traditional MTR Lunch Thali", 320, "Main Course", "Iconic multi-course South Indian vegetarian meals with sambar, rasam, kosambari, poori, and sweets", "https://images.unsplash.com/photo-1610057099443-fde8c4d50f91?w=500"],
        [7, "Chandrahara", 85, "Desserts", "Signature MTR flaky layered pastry drenched in saffron cardamom syrup and khoya", "https://images.unsplash.com/photo-1593701461250-d7b22dfd3a77?w=500"],
        [7, "MTR Silver Cup Filter Coffee", 55, "Beverages", "Rich Chickmagalur-Coorg blend filter coffee served in MTR's signature silver tumbler", "https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=500"],

        // 8. Taaza Thindi (ID: 8)
        [8, "Crisp Medu Vada", 40, "Appetizers", "Piping hot golden lentil vada served with freshly ground coconut chutney", "https://images.unsplash.com/photo-1601050690597-df0568f70950?w=500"],
        [8, "Taaza Butter Masala Dosa", 75, "Main Course", "Jayanagar's beloved crisp golden dosa layered with red garlic chutney and potato masala", "https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=500"],
        [8, "2 Idli & 1 Vada Plate", 60, "Main Course", "Soft steamed rice cakes paired with crisp vada and warm sambar", "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=500"],
        [8, "Kesari Bath", 45, "Desserts", "Fragrant saffron ghee rava halwa studded with cashews", "https://images.unsplash.com/photo-1593701461250-d7b22dfd3a77?w=500"],
        [8, "Jayanagar Filter Kaapi", 30, "Beverages", "Aromatic freshly brewed South Indian filter coffee", "https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=500"],

        // 9. CTR - Shri Sagar (ID: 9)
        [9, "Mangalore Bajji (4 pcs)", 70, "Appetizers", "Golden crispy fried maida fritters served piping hot with coconut chutney", "https://images.unsplash.com/photo-1601050690597-df0568f70950?w=500"],
        [9, "Famous Benne Masala Dosa", 110, "Main Course", "Iconic Malleshwaram crispy golden dosa roasted in pure white butter with spiced potato filling", "https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=500"],
        [9, "Steamed Idli Vada Combo", 90, "Main Course", "Two fluffy steamed rice cakes and a crispy medu vada with hot lentil sambar", "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=500"],
        [9, "Poori with Potato Saagu", 85, "Main Course", "Fluffy puffed whole wheat breads with traditional mild spiced vegetable saagu", "https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?w=500"],
        [9, "Ghee Kesari Bath", 65, "Desserts", "Aromatic semolina sweet infused with pure saffron, ghee, roasted cashews and raisins", "https://images.unsplash.com/photo-1593701461250-d7b22dfd3a77?w=500"],
        [9, "Traditional Filter Coffee", 45, "Beverages", "Authentic strong decoction South Indian coffee frothed in a brass tumbler", "https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=500"],

        // 10. Nagarjuna Restaurant (ID: 10)
        [10, "Nagarjuna Signature Roast Chicken", 360, "Appetizers", "Tender chicken pieces pan-roasted dry with shallots, crushed peppercorns and curry leaves", "https://images.unsplash.com/photo-1565557623262-b51c2513a641?w=500"],
        [10, "Chilly Paneer Andhra Style", 280, "Appetizers", "Cubes of cottage cheese tossed in spicy and tangy green chilli reduction", "https://images.unsplash.com/photo-1589302168068-964664d93dc0?w=500"],
        [10, "Authentic Andhra Meals Thali", 340, "Main Course", "Unlimited rice with Gongura pickle, gunpowder podi, pure ghee, pappu, sambar, rasam, and curd", "https://images.unsplash.com/photo-1610057099443-fde8c4d50f91?w=500"],
        [10, "Guntur Mutton Curry", 460, "Main Course", "Slow cooked tender mutton simmered in fiery red chilli gravy from Guntur", "https://images.unsplash.com/photo-1544025162-d76694265947?w=500"],
        [10, "Paan Flavoured Kulfi", 140, "Desserts", "Traditional dense frozen dairy dessert infused with sweet betel leaf and gulkand", "https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=500"],
        [10, "Spicy Andhra Chaas", 70, "Beverages", "Chilled spiced buttermilk with tempered mustard seeds and coriander", "https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?w=500"],

        // 11. The Rameshwaram Cafe (ID: 11)
        [11, "Ghee Pudi Idli (2 pcs)", 95, "Appetizers", "Soft steamed idlis generously coated in spicy roasted lentil podi and warm pure ghee", "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=500"],
        [11, "Ghee Pudi Masala Dosa", 155, "Main Course", "Signature extra-crisp golden dosa smeared with aromatic gunpowder podi, pure ghee, and potato masala", "https://images.unsplash.com/photo-1610192244261-3f33de3f55e4?w=500"],
        [11, "Ven Pongal with Ghee & Cashews", 115, "Main Course", "Creamy pepper-cumin spiced rice and moong dal cooked with generous cow ghee", "https://images.unsplash.com/photo-1589302168068-964664d93dc0?w=500"],
        [11, "Garlic Roast Dosa", 160, "Main Course", "Crisp dosa layered with fiery roasted garlic chutney and ghee", "https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=500"],
        [11, "Sakkarai Pongal", 90, "Desserts", "Traditional temple-style sweet jaggery rice pudding enriched with cardamom and cashews", "https://images.unsplash.com/photo-1593701461250-d7b22dfd3a77?w=500"],
        [11, "Rameshwaram Special Filter Coffee", 60, "Beverages", "Rich, bold South Indian filter coffee topped with velvety milk froth", "https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=500"]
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

      // 2. Vidyarthi Bhavan Partner (ID: 1)
      const [vbUser] = await conn.query(
        `INSERT INTO users (name, email, password_hash, role, restaurant_id, phone)
         VALUES (?, ?, ?, ?, 1, ?)`,
        ["Adamya (Vidyarthi Bhavan)", "vidyarthi@tablemate.com", partnerPass, "restaurant", "+91 98888 11111"]
      );
      await conn.query('UPDATE restaurants SET owner_id = ? WHERE id = 1', [vbUser.insertId]);

      // 3. Brahmin's Coffee Bar Partner (ID: 2)
      const [bcbUser] = await conn.query(
        `INSERT INTO users (name, email, password_hash, role, restaurant_id, phone)
         VALUES (?, ?, ?, ?, 2, ?)`,
        ["Hithaish (Brahmin's Coffee Bar)", "brahmins@tablemate.com", partnerPass, "restaurant", "+91 98888 22222"]
      );
      await conn.query('UPDATE restaurants SET owner_id = ? WHERE id = 2', [bcbUser.insertId]);

      // 4. MTR Partner (ID: 7)
      const [mtrUser] = await conn.query(
        `INSERT INTO users (name, email, password_hash, role, restaurant_id, phone)
         VALUES (?, ?, ?, ?, 7, ?)`,
        ["Abhishek (MTR)", "mtr@tablemate.com", partnerPass, "restaurant", "+91 98888 33333"]
      );
      await conn.query('UPDATE restaurants SET owner_id = ? WHERE id = 7', [mtrUser.insertId]);

      // 5. Customer
      await conn.query(
        `INSERT INTO users (name, email, password_hash, role, phone)
         VALUES (?, ?, ?, ?, ?)`,
        ["Aadesh", "aadesh@tablemate.com", userPass, "customer", "+91 98450 12345"]
      );

      console.log("South Indian Restaurants (Basavanagudi & Surrounding Bengaluru) seeded successfully:");
      console.log("  1. Vidyarthi Bhavan (Basavanagudi)       - Partner: vidyarthi@tablemate.com");
      console.log("  2. Brahmin's Coffee Bar (Basavanagudi)   - Partner: brahmins@tablemate.com");
      console.log("  3. Hotel Dwaraka (NR Colony, Basavanagudi)");
      console.log("  4. Upahara Darshini (DVG Road, Basavanagudi)");
      console.log("  5. Kamat Bugle Rock (Basavanagudi)");
      console.log("  6. SLV Corner Restaurant (Basavanagudi)");
      console.log("  7. MTR (Lalbagh Road, Mavalli)           - Partner: mtr@tablemate.com");
      console.log("  8. Taaza Thindi (Jayanagar)");
      console.log("  9. CTR Shri Sagar (Malleshwaram)");
      console.log(" 10. Nagarjuna Restaurant (Residency Road)");
      console.log(" 11. The Rameshwaram Cafe (Indiranagar)");
      console.log("  All Partner passwords: partner123");
      console.log("  Admin: admin@tablemate.com / admin123");
    }

    console.log("Database schema & South Indian restaurants verified.");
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
