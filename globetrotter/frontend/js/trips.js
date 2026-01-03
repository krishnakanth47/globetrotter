class TripManager {
    constructor() {
        this.apiBase = 'http://localhost:5000/api';
        this.currentUser = JSON.parse(localStorage.getItem('user'));
        this.initDashboard();
    }

    async initDashboard() {
        await this.loadUserTrips();
        this.initEventListeners();
        this.updateWelcomeMessage();
    }

    updateWelcomeMessage() {
        const welcomeEl = document.querySelector('.welcome-message');
        if (welcomeEl && this.currentUser) {
            const hours = new Date().getHours();
            const greeting = hours < 12 ? 'Good Morning' : 
                           hours < 18 ? 'Good Afternoon' : 'Good Evening';
            
            welcomeEl.innerHTML = `
                <h1>${greeting}, ${this.currentUser.name}!</h1>
                <p>Ready to plan your next adventure?</p>
            `;
        }
    }

    async loadUserTrips() {
        try {
            const response = await fetch(`${this.apiBase}/trips`, {
                credentials: 'include'
            });
            
            if (response.ok) {
                const trips = await response.json();
                this.renderTripCards(trips);
            }
        } catch (error) {
            console.error('Error loading trips:', error);
        }
    }

    renderTripCards(trips) {
        const container = document.querySelector('.trip-grid');
        if (!container) return;
        
        if (trips.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-plane-departure fa-3x"></i>
                    <h3>No trips yet</h3>
                    <p>Start planning your first adventure!</p>
                    <button class="btn btn-primary" id="createFirstTrip">
                        <i class="fas fa-plus"></i> Create Your First Trip
                    </button>
                </div>
            `;
            
            document.getElementById('createFirstTrip')?.addEventListener('click', () => {
                window.location.href = 'create-trip.html';
            });
            return;
        }
        
        container.innerHTML = trips.map(trip => `
            <div class="trip-card" data-trip-id="${trip.id}">
                <div class="trip-image">
                    <div class="trip-actions">
                        <button class="btn-icon" onclick="tripManager.editTrip(${trip.id})">
                            <i class="fas fa-edit"></i>
                        </button>
                        <button class="btn-icon" onclick="tripManager.deleteTrip(${trip.id})">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </div>
                <div class="trip-info">
                    <h3 class="trip-title">${trip.name}</h3>
                    <div class="trip-dates">
                        <i class="far fa-calendar"></i>
                        ${new Date(trip.start_date).toLocaleDateString()} - ${new Date(trip.end_date).toLocaleDateString()}
                    </div>
                    <p class="trip-description">${trip.description || 'No description'}</p>
                    
                    <div class="trip-stats">
                        <div class="stat-item">
                            <div class="stat-value">${trip.stop_count}</div>
                            <div class="stat-label">Stops</div>
                        </div>
                        <div class="stat-item">
                            <div class="stat-value">$${trip.total_budget}</div>
                            <div class="stat-label">Budget</div>
                        </div>
                        <div class="stat-item">
                            <div class="stat-value">${this.calculateTripDays(trip.start_date, trip.end_date)}</div>
                            <div class="stat-label">Days</div>
                        </div>
                    </div>
                </div>
            </div>
        `).join('');
        
        // Add click event to trip cards
        document.querySelectorAll('.trip-card').forEach(card => {
            card.addEventListener('click', (e) => {
                if (!e.target.closest('.btn-icon')) {
                    const tripId = card.dataset.tripId;
                    this.viewTripDetails(tripId);
                }
            });
        });
    }

    calculateTripDays(startDate, endDate) {
        const start = new Date(startDate);
        const end = new Date(endDate);
        return Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1;
    }

    initEventListeners() {
        // Plan New Trip button
        document.getElementById('planNewTrip')?.addEventListener('click', () => {
            window.location.href = 'create-trip.html';
        });
        
        // Search functionality
        const searchInput = document.querySelector('.search-bar input');
        if (searchInput) {
            searchInput.addEventListener('input', (e) => this.searchTrips(e.target.value));
        }
    }

    async searchTrips(query) {
        const trips = await this.loadUserTrips(); // This would need filtering logic
        // In a real app, you would implement search filtering here
    }

    viewTripDetails(tripId) {
        window.location.href = `itinerary.html?trip_id=${tripId}`;
    }

    async editTrip(tripId) {
        window.location.href = `edit-trip.html?trip_id=${tripId}`;
    }

    async deleteTrip(tripId) {
        if (confirm('Are you sure you want to delete this trip?')) {
            try {
                const response = await fetch(`${this.apiBase}/trips/${tripId}`, {
                    method: 'DELETE',
                    credentials: 'include'
                });
                
                if (response.ok) {
                    this.showNotification('Trip deleted successfully!', 'success');
                    this.loadUserTrips();
                }
            } catch (error) {
                this.showNotification('Error deleting trip', 'error');
                console.error('Delete error:', error);
            }
        }
    }

    showNotification(message, type = 'info') {
        const notification = document.createElement('div');
        notification.className = `notification notification-${type}`;
        notification.innerHTML = `
            <div class="notification-content">
                <i class="fas fa-${type === 'success' ? 'check-circle' : 'exclamation-circle'}"></i>
                <span>${message}</span>
            </div>
        `;
        
        document.body.appendChild(notification);
        
        setTimeout(() => {
            notification.remove();
        }, 3000);
    }
}

// Initialize trip manager
let tripManager;
document.addEventListener('DOMContentLoaded', () => {
    tripManager = new TripManager();
});