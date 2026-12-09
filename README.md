# Restaurant Pre-Ordering, Floorplan Reservation & Portal System (Tablemate)

A full-stack web application allowing users to find nearby restaurants, select arrival times, pick specific tables using a visual floorplan, pre-order food, and pay a deposit.

Now enhanced with **Role-Based Access Control (RBAC)**, an **Admin Portal**, an **Individual Restaurant Partner Portal**, and an **Individual Customer Portal**.

---

## 🌟 Key Features

### 1. 🛡️ Admin Portal (`#admin`)
* **System Overview & Analytics**: Live stat counters for restaurants, users, role breakdowns, total reservations, and deposits collected.
* **Restaurant Management**: View, add new venues, edit details (name, address, coordinates, hours, cover image), assign owners, or delete venues.
* **User Management**: View all registered accounts, change roles (`admin`, `restaurant`, `customer`), link users to specific restaurants, reset passwords, or delete users.
* **All Bookings Monitor**: Full visibility over all table reservations across every venue.

### 2. 🍽️ Restaurant Partner Portal & Dashboard (`#dashboard`)
* **Individual Restaurant Signup & Login**: Direct onboarding for restaurant owners.
* **Live Reservation & Order Management**: Review incoming bookings, assigned table numbers, arrival time, deposit paid, and customer's pre-ordered food items with status toggles (`CONFIRMED`, `COMPLETED`, `CANCELLED`).
* **Interactive Floorplan & Table Manager**: Add, edit (table label, seating capacity, X/Y % coordinates), and delete floorplan tables.
* **Menu Item Catalog**: Add new dishes, edit prices, assign categories (`Appetizers`, `Main Course`, `Desserts`, `Beverages`), descriptions, and photos.
* **Restaurant Profile Settings**: Modify operating hours, address, and venue photos.

### 3. 👤 Customer Experience & Portal (`#my-bookings` / `#discover`)
* **Guest or Registered Checkout**: Customers can book and pre-order as guests without signing up, OR create an account.
* **Customer Signup & Login**: Quick sign-up with email and password.
* **My Bookings History**: Logged-in customers can view their upcoming and past bookings, booked table details, and pre-ordered dishes.
* **Auto-fill Details**: Logged-in users have their name, email, and phone pre-filled at checkout.

---

## 🔑 Demo Accounts (1-Click in Login Dialog)

| Role | Email | Password | Description |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin@tablemate.com` | `admin123` | Full access to Admin Portal & all restaurants |
| **Partner (Vidyarthi Bhavan)** | `vidyarthi@tablemate.com` | `partner123` | Adamya — manages Vidyarthi Bhavan (Basavanagudi) |
| **Partner (Brahmin's Coffee Bar)** | `brahmins@tablemate.com` | `partner123` | Hithaish — manages Brahmin's Coffee Bar (Basavanagudi) |
| **Partner (MTR)** | `mtr@tablemate.com` | `partner123` | Abhishek — manages MTR - Mavalli Tiffin Rooms (Lalbagh Rd) |
| **Customer** | `aadesh@tablemate.com` | `user123` | Aadesh — browses venues, books tables & manages My Bookings |

---

## 🚀 How to Run

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment** (`.env`):
   ```env
   MYSQL_HOST=localhost
   MYSQL_USER=root
   MYSQL_PASSWORD=your_password
   MYSQL_DATABASE=tablemate
   MYSQL_PORT=3306
   JWT_SECRET=your_jwt_secret_key
   ```

3. **Initialize Database Schema & Seeds**:
   ```bash
   npm run seed
   ```

4. **Start the Server**:
   ```bash
   npm start
   ```

5. **Open in browser**:
   Visit [http://localhost:3000](http://localhost:3000)
