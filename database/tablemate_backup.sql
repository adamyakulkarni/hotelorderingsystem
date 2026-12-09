-- MySQL dump 10.13  Distrib 26.10.0, for macos26.6 (arm64)
--
-- Host: 127.0.0.1    Database: tablemate
-- ------------------------------------------------------
-- Server version	26.7.0

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `menu_items`
--

DROP TABLE IF EXISTS `menu_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `menu_items` (
  `id` int NOT NULL AUTO_INCREMENT,
  `restaurant_id` int NOT NULL,
  `name` varchar(255) NOT NULL,
  `price` double NOT NULL,
  `category` varchar(100) DEFAULT 'Main Course',
  `description` text,
  `image_url` text,
  PRIMARY KEY (`id`),
  KEY `restaurant_id` (`restaurant_id`),
  CONSTRAINT `menu_items_ibfk_1` FOREIGN KEY (`restaurant_id`) REFERENCES `restaurants` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=52 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `menu_items`
--

LOCK TABLES `menu_items` WRITE;
/*!40000 ALTER TABLE `menu_items` DISABLE KEYS */;
INSERT INTO `menu_items` VALUES (1,1,'Tin Man Fiery Chicken Wings',395,'Appetizers','Signature crispy wings tossed in homemade smoky spicy bird\'s eye chili glaze','https://images.unsplash.com/photo-1567620832903-9fc6debc209f?w=500'),(2,1,'Loaded Cheesy Nachos',345,'Appetizers','Crisp tortillas with cheddar melt, jalapeños, refried beans, and pico de gallo','https://images.unsplash.com/photo-1513456852971-30c0b8199d4d?w=500'),(3,1,'Classic Wood-Fired Margherita Pizza',495,'Main Course','Hand-stretched crust with San Marzano sauce, fresh mozzarella, and aromatic basil','https://images.unsplash.com/photo-1604382355076-af4b0eb60143?w=500'),(4,1,'Smoked BBQ Pork Ribs',685,'Main Course','Slow cooked tender ribs glazed with house beer-infused BBQ marinade','https://images.unsplash.com/photo-1544025162-d76694265947?w=500'),(5,1,'Warm Gooey Apple Crumble',325,'Desserts','Spiced Himachal apples baked under cinnamon crumble with vanilla bean scoop','https://images.unsplash.com/photo-1588195538326-c5b1e9f80a1b?w=500'),(6,1,'Tint-in-Toit Wheat Craft Brew',295,'Beverages','Refreshing classic Belgian wheat beer with subtle notes of coriander and orange peel','https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5?w=500'),(7,2,'Crispy Chicken 65 (Boneless)',340,'Appetizers','Iconic spicy deep-fried chicken cubes tempered with curry leaves and green chilies','https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?w=500'),(8,2,'Andhra Chilli Chicken',330,'Appetizers','Tender chicken cooked dry with green chillies, onions, and fiery Andhra spices','https://images.unsplash.com/photo-1565557623262-b51c2513a641?w=500'),(9,2,'Meghana Special Chicken Biryani',360,'Main Course','Bengaluru\'s legendary dum biryani layered with aromatic seeraga samba rice and boneless chicken','https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=500'),(10,2,'Meghana Paneer Biryani',310,'Main Course','Fragrant saffron rice layered with marinated soft cottage cheese and fried onions','https://images.unsplash.com/photo-1589302168068-964664d93dc0?w=500'),(11,2,'Warm Gulab Jamun (2 pcs)',120,'Desserts','Soft golden milk dumplings soaked in cardamom rose syrup','https://images.unsplash.com/photo-1593701461250-d7b22dfd3a77?w=500'),(12,2,'Chilled Masala Buttermilk',60,'Beverages','Refreshing churned curd with crushed ginger, green chilli, and coriander','https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?w=500'),(13,3,'Peri Peri French Fries',170,'Appetizers','Golden crisp french fries dusted generously with zesty African peri peri spice','https://images.unsplash.com/photo-1576107232684-1279f3908594?w=500'),(14,3,'All American Cheese Burger',280,'Main Course','Legendary grilled patty topped with melted cheddar cheese, gherkins, and secret mustard relish','https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=500'),(15,3,'Tandoori Chicken Burger',295,'Main Course','Smoky roasted chicken fillet with mint mayo and crisp iceberg lettuce','https://images.unsplash.com/photo-1550547660-d9450f859349?w=500'),(16,3,'Creamy Alfredo Pasta',290,'Main Course','Penne tossed in rich garlic parmesan cream sauce with grilled mushrooms','https://images.unsplash.com/photo-1612874742237-6526221588e3?w=500'),(17,3,'Dutch Truffle Chocolate Cake',180,'Desserts','Decadent dark chocolate ganache layered with moist sponge','https://images.unsplash.com/photo-1606313564200-e75d5e30476c?w=500'),(18,3,'Ferrero Rocher Thick Shake',240,'Beverages','Blended rich hazelnut chocolate shake topped with crushed waffle and whipped cream','https://images.unsplash.com/photo-1572490122747-3968b75cc699?w=500'),(19,4,'Mangalore Bajji (4 pcs)',70,'Appetizers','Golden crispy fried maida fritters served piping hot with coconut chutney','https://images.unsplash.com/photo-1601050690597-df0568f70950?w=500'),(20,4,'Famous Benne Masala Dosa',110,'Main Course','Iconic Malleshwaram crispy golden dosa roasted in pure white butter with spiced potato filling','https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=500'),(21,4,'Steamed Idli Vada Combo',90,'Main Course','Two fluffy steamed rice cakes and a crispy medu vada with hot lentil sambar','https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=500'),(22,4,'Poori with Potato Saagu',85,'Main Course','Fluffy puffed whole wheat breads with traditional mild spiced vegetable saagu','https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?w=500'),(23,4,'Ghee Kesari Bath',65,'Desserts','Aromatic semolina sweet infused with pure saffron, ghee, roasted cashews and raisins','https://images.unsplash.com/photo-1593701461250-d7b22dfd3a77?w=500'),(24,4,'Traditional Filter Coffee',45,'Beverages','Authentic strong decoction South Indian coffee frothed in a brass tumbler','https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=500'),(25,5,'Nagarjuna Signature Roast Chicken',360,'Appetizers','Tender chicken pieces pan-roasted dry with shallots, crushed peppercorns and curry leaves','https://images.unsplash.com/photo-1565557623262-b51c2513a641?w=500'),(26,5,'Chilly Paneer Andhra Style',280,'Appetizers','Cubes of cottage cheese tossed in spicy and tangy green chilli reduction','https://images.unsplash.com/photo-1589302168068-964664d93dc0?w=500'),(27,5,'Authentic Andhra Meals Thali',340,'Main Course','Unlimited rice with Gongura pickle, gunpowder podi, pure ghee, pappu, sambar, rasam, and curd','https://images.unsplash.com/photo-1610057099443-fde8c4d50f91?w=500'),(28,5,'Guntur Mutton Curry',460,'Main Course','Slow cooked tender mutton simmered in fiery red chilli gravy from Guntur','https://images.unsplash.com/photo-1544025162-d76694265947?w=500'),(29,5,'Paan Flavoured Kulfi',140,'Desserts','Traditional dense frozen dairy dessert infused with sweet betel leaf and gulkand','https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=500'),(30,5,'Spicy Andhra Chaas',70,'Beverages','Chilled spiced buttermilk with tempered mustard seeds and coriander','https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?w=500'),(31,6,'Crispy Rava Vada (2 pcs)',65,'Appetizers','Crunchy semolina donut fritters flavored with ginger, crushed pepper, and curry leaves','https://images.unsplash.com/photo-1601050690597-df0568f70950?w=500'),(32,6,'Legendary VB Crispy Butter Masala Dosa',105,'Main Course','Basavanagudi\'s 80-year-old heritage thick, golden-brown crust dosa with rich potato bhaji','https://images.unsplash.com/photo-1610192244261-3f33de3f55e4?w=500'),(33,6,'Khara Bath (Traditional Upma)',60,'Main Course','Savory roasted rava cooked with fresh vegetables, mustard, and fragrant spices','https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=500'),(34,6,'Pineapple Kesari Bath',70,'Desserts','Sweet semolina pudding enriched with juicy chunks of fresh pineapple and ghee','https://images.unsplash.com/photo-1593701461250-d7b22dfd3a77?w=500'),(35,6,'Heritage Degree Filter Kaapi',40,'Beverages','Piped hot, freshly brewed South Indian chicory-blend coffee with frothy milk','https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=500');
/*!40000 ALTER TABLE `menu_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `reservations`
--

DROP TABLE IF EXISTS `reservations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `reservations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `restaurant_id` int NOT NULL,
  `table_id` int NOT NULL,
  `user_id` int DEFAULT NULL,
  `customer_name` varchar(255) NOT NULL,
  `customer_email` varchar(255) DEFAULT NULL,
  `customer_phone` varchar(50) DEFAULT NULL,
  `arrival_time` varchar(100) NOT NULL,
  `deposit_paid` double NOT NULL,
  `order_items_json` json DEFAULT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'CONFIRMED',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `restaurant_id` (`restaurant_id`),
  KEY `table_id` (`table_id`),
  KEY `user_id` (`user_id`),
  CONSTRAINT `reservations_ibfk_1` FOREIGN KEY (`restaurant_id`) REFERENCES `restaurants` (`id`) ON DELETE CASCADE,
  CONSTRAINT `reservations_ibfk_2` FOREIGN KEY (`table_id`) REFERENCES `tables` (`id`) ON DELETE CASCADE,
  CONSTRAINT `reservations_ibfk_3` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=52 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `reservations`
--

LOCK TABLES `reservations` WRITE;
/*!40000 ALTER TABLE `reservations` DISABLE KEYS */;
INSERT INTO `reservations` VALUES (1,6,24,5,'Aarav Sharma','aarav@tablemate.com','+91 98450 12345','2026-11-12 11:30',46,'[{\"id\": 31, \"name\": \"Crispy Rava Vada (2 pcs)\", \"price\": 65, \"quantity\": 1}, {\"id\": 32, \"name\": \"Legendary VB Crispy Butter Masala Dosa\", \"price\": 105, \"quantity\": 1}, {\"id\": 33, \"name\": \"Khara Bath (Traditional Upma)\", \"price\": 60, \"quantity\": 1}]','CONFIRMED','2026-11-12 03:32:02');
/*!40000 ALTER TABLE `reservations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `restaurants`
--

DROP TABLE IF EXISTS `restaurants`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `restaurants` (
  `id` int NOT NULL AUTO_INCREMENT,
  `owner_id` int DEFAULT NULL,
  `name` varchar(255) NOT NULL,
  `address` text NOT NULL,
  `lat` double NOT NULL,
  `lng` double NOT NULL,
  `image_url` text,
  `opening_time` varchar(10) DEFAULT '09:00',
  `closing_time` varchar(10) DEFAULT '22:00',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `fk_restaurant_owner` (`owner_id`),
  CONSTRAINT `fk_restaurant_owner` FOREIGN KEY (`owner_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=52 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `restaurants`
--

LOCK TABLES `restaurants` WRITE;
/*!40000 ALTER TABLE `restaurants` DISABLE KEYS */;
INSERT INTO `restaurants` VALUES (1,2,'Toit Brewpub','298, 100 Feet Road, Near KFC Signal, Indiranagar, Bengaluru',12.9793,77.6406,'https://images.unsplash.com/photo-1514933651103-005eec06c04b?w=600','12:00','23:30','2026-11-08 02:44:27'),(2,3,'Meghana Foods','124, 1st Cross, 5th Block, KHB Colony, Koramangala, Bengaluru',12.9345,77.6189,'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=600','11:30','23:00','2026-11-08 02:44:27'),(3,4,'Truffles','22, St. Marks Road, Shanthala Nagar, Ashok Nagar, Bengaluru',12.9719,77.601,'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600','11:00','23:00','2026-11-08 02:44:27'),(4,NULL,'CTR (Shri Sagar)','7th Cross Road, Margosa Road, Malleshwaram, Bengaluru',13.0031,77.5694,'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=600','07:30','21:30','2026-11-08 02:44:27'),(5,NULL,'Nagarjuna Restaurant','44/1, Residency Road, Shanthala Nagar, Richmond Town, Bengaluru',12.9698,77.6054,'https://images.unsplash.com/photo-1610057099443-fde8c4d50f91?w=600','12:00','22:45','2026-11-08 02:44:27'),(6,NULL,'Vidyarthi Bhavan','32, Gandhi Bazaar Main Road, Basavanagudi, Bengaluru',12.9427,77.5739,'https://images.unsplash.com/photo-1610192244261-3f33de3f55e4?w=600','06:30','20:30','2026-11-08 02:44:27');
/*!40000 ALTER TABLE `restaurants` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `tables`
--

DROP TABLE IF EXISTS `tables`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `tables` (
  `id` int NOT NULL AUTO_INCREMENT,
  `restaurant_id` int NOT NULL,
  `table_number` varchar(50) NOT NULL,
  `capacity` int NOT NULL DEFAULT '4',
  `pos_x` double NOT NULL DEFAULT '20',
  `pos_y` double NOT NULL DEFAULT '20',
  `status` varchar(20) NOT NULL DEFAULT 'AVAILABLE',
  PRIMARY KEY (`id`),
  KEY `restaurant_id` (`restaurant_id`),
  CONSTRAINT `tables_ibfk_1` FOREIGN KEY (`restaurant_id`) REFERENCES `restaurants` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=52 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `tables`
--

LOCK TABLES `tables` WRITE;
/*!40000 ALTER TABLE `tables` DISABLE KEYS */;
INSERT INTO `tables` VALUES (1,1,'T1',2,20,25,'AVAILABLE'),(2,1,'T2',2,20,75,'AVAILABLE'),(3,1,'T3',4,50,25,'AVAILABLE'),(4,1,'T4',4,50,75,'AVAILABLE'),(5,1,'T5',6,80,50,'AVAILABLE'),(6,2,'T1',2,25,30,'AVAILABLE'),(7,2,'T2',4,75,30,'AVAILABLE'),(8,2,'T3',4,25,70,'AVAILABLE'),(9,2,'T4',6,75,70,'AVAILABLE'),(10,2,'T5',8,50,50,'AVAILABLE'),(11,3,'T1',2,25,25,'AVAILABLE'),(12,3,'T2',4,75,25,'AVAILABLE'),(13,3,'T3',4,25,75,'AVAILABLE'),(14,3,'T4',4,75,75,'AVAILABLE'),(15,4,'T1',2,20,30,'AVAILABLE'),(16,4,'T2',4,50,30,'AVAILABLE'),(17,4,'T3',4,80,30,'AVAILABLE'),(18,4,'T4',6,50,70,'AVAILABLE'),(19,5,'T1',2,25,30,'AVAILABLE'),(20,5,'T2',4,75,30,'AVAILABLE'),(21,5,'T3',6,25,70,'AVAILABLE'),(22,5,'T4',8,75,70,'AVAILABLE'),(23,6,'T1',2,25,25,'AVAILABLE'),(24,6,'T2',4,75,25,'AVAILABLE'),(25,6,'T3',4,25,75,'AVAILABLE'),(26,6,'T4',4,75,75,'AVAILABLE');
/*!40000 ALTER TABLE `tables` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `email` varchar(255) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `role` varchar(50) NOT NULL DEFAULT 'customer',
  `restaurant_id` int DEFAULT NULL,
  `phone` varchar(50) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`),
  KEY `restaurant_id` (`restaurant_id`),
  CONSTRAINT `users_ibfk_1` FOREIGN KEY (`restaurant_id`) REFERENCES `restaurants` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=52 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` VALUES (1,'System Administrator','admin@tablemate.com','$2b$10$cm1Md7WKVQ32BPX.2gcumuNQDEC2yGdq8BKPYz9gK1R01iV2vNHdm','admin',NULL,'+91 99000 11223','2026-11-08 02:44:27'),(2,'Mukesh Sharma (Toit Manager)','toit@tablemate.com','$2b$10$Xg.uYS5wwKlG9XtJPLcOHeZCmrHES.SYPszPRakTOR960J4uxGkqK','restaurant',1,'+91 98888 11111','2026-11-08 02:44:27'),(3,'Ramesh Babu (Meghana Foods)','meghana@tablemate.com','$2b$10$Xg.uYS5wwKlG9XtJPLcOHeZCmrHES.SYPszPRakTOR960J4uxGkqK','restaurant',2,'+91 98888 22222','2026-11-08 02:44:27'),(4,'Avinash Kamath (Truffles)','truffles@tablemate.com','$2b$10$Xg.uYS5wwKlG9XtJPLcOHeZCmrHES.SYPszPRakTOR960J4uxGkqK','restaurant',3,'+91 98888 33333','2026-11-08 02:44:27'),(5,'Aarav Sharma','aarav@tablemate.com','$2b$10$HFcMCu8g/.AT4kFYLmyXleAILM.zvnF7jJxWPRi0m4pKulkBxtHeq','customer',NULL,'+91 98450 12345','2026-11-08 02:44:27');
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-12-09 18:07:31
