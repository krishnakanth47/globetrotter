-- PostgreSQL Database Setup for GlobeTrotter

-- Create Database
CREATE DATABASE globetrotter;

-- Connect to database
\c globetrotter

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users Table
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(120) UNIQUE NOT NULL,
    password_hash VARCHAR(256) NOT NULL,
    name VARCHAR(100) NOT NULL,
    profile_pic VARCHAR(500),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Trips Table
CREATE TABLE trips (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(200) NOT NULL,
    description TEXT,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    total_budget DECIMAL(10,2) DEFAULT 0,
    is_public BOOLEAN DEFAULT FALSE,
    cover_photo VARCHAR(500),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Cities Table
CREATE TABLE cities (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    country VARCHAR(100) NOT NULL,
    country_code VARCHAR(10),
    latitude DECIMAL(9,6),
    longitude DECIMAL(9,6),
    cost_index DECIMAL(5,2) DEFAULT 1.0,
    popularity_score INTEGER DEFAULT 0,
    description TEXT,
    image_url VARCHAR(500)
);

-- Stops Table
CREATE TABLE stops (
    id SERIAL PRIMARY KEY,
    trip_id INTEGER REFERENCES trips(id) ON DELETE CASCADE,
    city_id INTEGER REFERENCES cities(id),
    arrival_date DATE NOT NULL,
    departure_date DATE NOT NULL,
    accommodation_budget DECIMAL(10,2) DEFAULT 0,
    transport_budget DECIMAL(10,2) DEFAULT 0
);

-- Activities Table
CREATE TABLE activities (
    id SERIAL PRIMARY KEY,
    name VARCHAR(200) NOT NULL,
    description TEXT,
    category VARCHAR(50),
    estimated_cost DECIMAL(10,2) DEFAULT 0,
    estimated_duration INTEGER,
    city_id INTEGER REFERENCES cities(id),
    tags VARCHAR(500),
    image_url VARCHAR(500)
);

-- Stop Activities (Bridge Table)
CREATE TABLE stop_activities (
    id SERIAL PRIMARY KEY,
    stop_id INTEGER REFERENCES stops(id) ON DELETE CASCADE,
    activity_id INTEGER REFERENCES activities(id),
    scheduled_date DATE NOT NULL,
    start_time TIME,
    end_time TIME,
    actual_cost DECIMAL(10,2),
    notes TEXT
);

-- Trip Shares Table
CREATE TABLE trip_shares (
    id SERIAL PRIMARY KEY,
    trip_id INTEGER REFERENCES trips(id) ON DELETE CASCADE,
    share_code VARCHAR(50) UNIQUE NOT NULL,
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP,
    view_count INTEGER DEFAULT 0
);

-- Create Indexes for Performance
CREATE INDEX idx_trips_user_id ON trips(user_id);
CREATE INDEX idx_stops_trip_id ON stops(trip_id);
CREATE INDEX idx_activities_city_id ON activities(city_id);
CREATE INDEX idx_stop_activities_stop_id ON stop_activities(stop_id);
CREATE INDEX idx_trip_shares_share_code ON trip_shares(share_code);

-- Insert Sample Cities
INSERT INTO cities (name, country, country_code, cost_index, popularity_score, description) VALUES
('Paris', 'France', 'FR', 1.5, 95, 'The city of love and lights, famous for the Eiffel Tower and Louvre Museum.'),
('Tokyo', 'Japan', 'JP', 1.8, 90, 'A vibrant metropolis blending ultramodern and traditional, from neon-lit skyscrapers to historic temples.'),
('New York', 'USA', 'US', 2.0, 92, 'The city that never sleeps, known for Times Square, Central Park, and the Statue of Liberty.'),
('Bali', 'Indonesia', 'ID', 0.8, 88, 'Tropical paradise with beautiful beaches, vibrant culture, and lush rice terraces.'),
('London', 'UK', 'GB', 1.7, 93, 'Historic city with royal palaces, the London Eye, and world-class museums.'),
('Rome', 'Italy', 'IT', 1.4, 89, 'The Eternal City, home to the Colosseum, Vatican City, and delicious Italian cuisine.'),
('Sydney', 'Australia', 'AU', 1.6, 85, 'Iconic harbor city with the Opera House and Sydney Harbour Bridge.'),
('Dubai', 'UAE', 'AE', 1.9, 87, 'Ultra-modern city with towering skyscrapers, luxury shopping, and desert landscapes.'),
('Bangkok', 'Thailand', 'TH', 0.9, 86, 'Vibrant city known for ornate temples, street food, and bustling markets.'),
('Barcelona', 'Spain', 'ES', 1.3, 84, 'Cosmopolitan city with Gaudi architecture, beautiful beaches, and vibrant nightlife.');

-- Insert Sample Activities
INSERT INTO activities (name, description, category, estimated_cost, estimated_duration, city_id) VALUES
('Eiffel Tower Visit', 'Visit the iconic iron lattice tower', 'sightseeing', 25.00, 2, 1),
('Louvre Museum', 'World''s largest art museum', 'culture', 17.00, 4, 1),
('Seine River Cruise', 'Scenic boat tour along the Seine', 'leisure', 15.00, 1, 1),
('Shibuya Crossing', 'Experience the world''s busiest pedestrian crossing', 'sightseeing', 0, 1, 2),
('Tsukiji Fish Market', 'Visit the famous seafood market', 'food', 0, 2, 2),
('Tokyo Skytree', 'Visit the tallest structure in Japan', 'sightseeing', 20.00, 2, 2),
('Statue of Liberty', 'Visit the iconic American monument', 'sightseeing', 18.50, 3, 3),
('Central Park Bike Tour', 'Guided bike tour through Central Park', 'adventure', 40.00, 2, 3),
('Broadway Show', 'Watch a world-class theater performance', 'entertainment', 100.00, 3, 3),
('Ubud Monkey Forest', 'Visit the sacred monkey sanctuary', 'nature', 8.00, 2, 4),
('Tanah Lot Temple', 'Visit the iconic sea temple', 'culture', 6.00, 2, 4),
('Bali Rice Terrace Walk', 'Walk through beautiful rice terraces', 'nature', 0, 3, 4);

-- Create a test user (password: test123)
INSERT INTO users (email, password_hash, name) VALUES 
('test@example.com', '$2b$12$e7LvL5qKz8k8Q8Q8Q8Q8QeN9dN9dN9dN9dN9dN9dN9dN9dN9dN9dN', 'Test User');