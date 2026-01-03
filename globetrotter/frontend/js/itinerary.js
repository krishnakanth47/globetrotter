// frontend/js/itinerary.js
class ItineraryManager {
    constructor() {
        this.apiBase = 'http://localhost:5000/api';
        this.currentTrip = null;
        this.currentStops = [];
        this.selectedActivities = [];
        this.tripId = this.getTripIdFromURL();
        this.initItinerary();
    }

    getTripIdFromURL() {
        const urlParams = new URLSearchParams(window.location.search);
        return urlParams.get('trip_id');
    }

    async initItinerary() {
        if (!this.tripId) {
            this.showError('No trip ID provided');
            return;
        }

        await this.loadTripData();
        this.initEventListeners();
        this.initDragAndDrop();
        this.renderTimeline();
        this.loadBudgetData();
    }

    async loadTripData() {
        try {
            const response = await fetch(`${this.apiBase}/trips/${this.tripId}`, {
                credentials: 'include'
            });
            
            if (response.ok) {
                this.currentTrip = await response.json();
                this.currentStops = this.currentTrip.stops || [];
                this.renderItinerary();
                this.updateTripHeader();
            } else {
                this.showError('Failed to load trip data');
            }
        } catch (error) {
            console.error('Error loading trip:', error);
            this.showError('Network error loading trip');
        }
    }

    updateTripHeader() {
        if (!this.currentTrip) return;
        
        const header = document.querySelector('.trip-header');
        if (header) {
            header.innerHTML = `
                <h1>${this.currentTrip.name}</h1>
                <div class="trip-meta">
                    <span><i class="far fa-calendar"></i> 
                        ${new Date(this.currentTrip.start_date).toLocaleDateString()} - 
                        ${new Date(this.currentTrip.end_date).toLocaleDateString()}
                    </span>
                    <span><i class="fas fa-map-marker-alt"></i> ${this.currentStops.length} stops</span>
                    <span><i class="fas fa-dollar-sign"></i> $${this.currentTrip.total_budget || 0}</span>
                </div>
                <p class="trip-description">${this.currentTrip.description || ''}</p>
            `;
        }
    }

    renderItinerary() {
        this.renderDaysView();
        this.renderStopsList();
        this.renderActivitySuggestions();
    }

    renderDaysView() {
        const container = document.getElementById('daysContainer');
        if (!container) return;

        // Calculate all days in the trip
        const startDate = new Date(this.currentTrip.start_date);
        const endDate = new Date(this.currentTrip.end_date);
        const totalDays = Math.ceil((endDate - startDate) / (1000 * 60 * 60 * 24)) + 1;
        
        let daysHTML = '';
        
        for (let i = 0; i < totalDays; i++) {
            const currentDate = new Date(startDate);
            currentDate.setDate(startDate.getDate() + i);
            
            // Find which stop this day belongs to
            const dayStop = this.findStopForDate(currentDate);
            const dayActivities = this.findActivitiesForDate(currentDate);
            
            daysHTML += `
                <div class="day-card" data-date="${currentDate.toISOString().split('T')[0]}">
                    <div class="day-header">
                        <h3>Day ${i + 1}</h3>
                        <span class="day-date">${currentDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</span>
                    </div>
                    
                    ${dayStop ? `
                        <div class="day-location">
                            <i class="fas fa-map-marker-alt"></i>
                            <strong>${dayStop.city.name}, ${dayStop.city.country}</strong>
                        </div>
                    ` : ''}
                    
                    <div class="day-activities" id="activities-day-${i + 1}">
                        ${dayActivities.length === 0 ? 
                            '<p class="no-activities">No activities planned</p>' : 
                            dayActivities.map(activity => this.renderActivityItem(activity)).join('')
                        }
                    </div>
                    
                    <div class="day-actions">
                        <button class="btn btn-sm btn-outline" onclick="itinerary.showAddActivityModal(${i + 1}, '${currentDate.toISOString().split('T')[0]}')">
                            <i class="fas fa-plus"></i> Add Activity
                        </button>
                    </div>
                </div>
            `;
        }
        
        container.innerHTML = daysHTML;
    }

    findStopForDate(date) {
        const dateStr = date.toISOString().split('T')[0];
        return this.currentStops.find(stop => {
            const arrival = new Date(stop.arrival_date).toISOString().split('T')[0];
            const departure = new Date(stop.departure_date).toISOString().split('T')[0];
            return dateStr >= arrival && dateStr <= departure;
        });
    }

    findActivitiesForDate(date) {
        const dateStr = date.toISOString().split('T')[0];
        let activities = [];
        
        this.currentStops.forEach(stop => {
            stop.activities.forEach(activity => {
                const activityDate = new Date(activity.scheduled_date || stop.arrival_date).toISOString().split('T')[0];
                if (activityDate === dateStr) {
                    activities.push({
                        ...activity,
                        city: stop.city
                    });
                }
            });
        });
        
        return activities;
    }

    renderActivityItem(activity) {
        const timeStr = activity.start_time ? 
            `${activity.start_time.substring(0, 5)} - ${activity.end_time.substring(0, 5)}` : 
            'All day';
        
        return `
            <div class="activity-item" draggable="true" data-activity-id="${activity.id}">
                <div class="activity-drag-handle">
                    <i class="fas fa-grip-vertical"></i>
                </div>
                <div class="activity-content">
                    <div class="activity-header">
                        <h5>${activity.name}</h5>
                        <span class="activity-cost">$${activity.estimated_cost || 0}</span>
                    </div>
                    <p class="activity-time">${timeStr}</p>
                    <p class="activity-description">${activity.description || ''}</p>
                    <div class="activity-tags">
                        <span class="tag tag-${activity.category || 'general'}">${activity.category || 'Activity'}</span>
                    </div>
                </div>
                <div class="activity-actions">
                    <button class="btn-icon" onclick="itinerary.editActivity(${activity.id})">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn-icon" onclick="itinerary.removeActivity(${activity.id})">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
        `;
    }

    renderStopsList() {
        const container = document.getElementById('stopsList');
        if (!container) return;

        container.innerHTML = this.currentStops.map((stop, index) => `
            <div class="stop-item" data-stop-id="${stop.id}">
                <div class="stop-number">${index + 1}</div>
                <div class="stop-info">
                    <h4>${stop.city.name}, ${stop.city.country}</h4>
                    <p class="stop-dates">
                        <i class="far fa-calendar"></i>
                        ${new Date(stop.arrival_date).toLocaleDateString()} - ${new Date(stop.departure_date).toLocaleDateString()}
                    </p>
                    <div class="stop-stats">
                        <span><i class="fas fa-bed"></i> $${stop.accommodation_budget || 0}</span>
                        <span><i class="fas fa-car"></i> $${stop.transport_budget || 0}</span>
                        <span><i class="fas fa-list"></i> ${stop.activities?.length || 0} activities</span>
                    </div>
                </div>
                <div class="stop-actions">
                    <button class="btn btn-sm btn-outline" onclick="itinerary.editStop(${stop.id})">
                        <i class="fas fa-edit"></i>
                    </button>
                </div>
            </div>
        `).join('');
    }

    initEventListeners() {
        // Search functionality
        document.getElementById('activitySearchInput')?.addEventListener('input', (e) => {
            this.searchActivities(e.target.value);
        });

        // Add stop button
        document.getElementById('addStopBtn')?.addEventListener('click', () => {
            this.showAddStopModal();
        });

        // Save itinerary button
        document.getElementById('saveItineraryBtn')?.addEventListener('click', () => {
            this.saveItinerary();
        });

        // Share trip button
        document.getElementById('shareTripBtn')?.addEventListener('click', () => {
            this.shareTrip();
        });

        // View toggle buttons
        document.querySelectorAll('.view-toggle-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const view = e.target.dataset.view;
                this.switchView(view);
            });
        });

        // Modal close buttons
        document.querySelectorAll('.modal .close').forEach(btn => {
            btn.addEventListener('click', () => {
                btn.closest('.modal').style.display = 'none';
            });
        });

        // Close modal when clicking outside
        window.onclick = (event) => {
            if (event.target.classList.contains('modal')) {
                event.target.style.display = 'none';
            }
        };
    }

    initDragAndDrop() {
        const daysContainer = document.getElementById('daysContainer');
        if (!daysContainer) return;

        daysContainer.addEventListener('dragover', (e) => {
            e.preventDefault();
        });

        daysContainer.addEventListener('drop', (e) => {
            e.preventDefault();
            const activityId = e.dataTransfer.getData('text/plain');
            const dayCard = e.target.closest('.day-card');
            
            if (dayCard && activityId) {
                const date = dayCard.dataset.date;
                this.moveActivityToDate(activityId, date);
            }
        });

        // Make activity items draggable
        setTimeout(() => {
            document.querySelectorAll('.activity-item').forEach(item => {
                item.addEventListener('dragstart', (e) => {
                    e.dataTransfer.setData('text/plain', item.dataset.activityId);
                    item.classList.add('dragging');
                });

                item.addEventListener('dragend', () => {
                    item.classList.remove('dragging');
                });
            });
        }, 100);
    }

    async moveActivityToDate(activityId, date) {
        try {
            const response = await fetch(`${this.apiBase}/stop-activities/${activityId}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                },
                credentials: 'include',
                body: JSON.stringify({
                    scheduled_date: date
                })
            });

            if (response.ok) {
                this.showNotification('Activity moved successfully!', 'success');
                this.loadTripData();
            }
        } catch (error) {
            this.showNotification('Error moving activity', 'error');
            console.error('Move activity error:', error);
        }
    }

    async searchActivities(query) {
        const container = document.getElementById('activitySearchResults');
        if (!container) return;

        if (!query || query.length < 2) {
            container.innerHTML = '<div class="empty-search">Type at least 2 characters to search</div>';
            return;
        }

        try {
            const response = await fetch(`${this.apiBase}/activities/search?q=${encodeURIComponent(query)}&trip_id=${this.tripId}`, {
                credentials: 'include'
            });
            
            if (response.ok) {
                const activities = await response.json();
                this.renderSearchResults(activities);
            }
        } catch (error) {
            console.error('Search error:', error);
        }
    }

    renderSearchResults(activities) {
        const container = document.getElementById('activitySearchResults');
        if (!container) return;

        if (!activities || activities.length === 0) {
            container.innerHTML = '<div class="no-results">No activities found</div>';
            return;
        }

        container.innerHTML = activities.map(activity => `
            <div class="search-result-item">
                <div class="activity-preview">
                    <h5>${activity.name}</h5>
                    <p class="activity-category">${activity.category} • ${activity.estimated_duration || '?'}h • $${activity.estimated_cost || 0}</p>
                    <p class="activity-description">${activity.description?.substring(0, 100)}...</p>
                </div>
                <button class="btn btn-sm btn-primary" onclick="itinerary.addActivityFromSearch(${activity.id})">
                    <i class="fas fa-plus"></i> Add
                </button>
            </div>
        `).join('');
    }

    showAddActivityModal(dayNumber, date) {
        this.currentDay = dayNumber;
        this.currentDate = date;
        
        const modal = document.getElementById('addActivityModal');
        if (modal) {
            modal.style.display = 'block';
            
            // Set date in form
            document.getElementById('activityDate').value = date;
            document.getElementById('activityDateDisplay').textContent = 
                `Day ${dayNumber} - ${new Date(date).toLocaleDateString()}`;
            
            // Load activity categories
            this.loadActivityCategories();
        }
    }

    async loadActivityCategories() {
        try {
            const response = await fetch(`${this.apiBase}/activities/categories`, {
                credentials: 'include'
            });
            
            if (response.ok) {
                const categories = await response.json();
                this.renderCategoryFilters(categories);
            }
        } catch (error) {
            console.error('Error loading categories:', error);
        }
    }

    renderCategoryFilters(categories) {
        const container = document.getElementById('activityCategories');
        if (!container) return;

        container.innerHTML = categories.map(category => `
            <button class="category-chip" data-category="${category}">
                ${category}
            </button>
        `).join('');

        // Add event listeners
        container.querySelectorAll('.category-chip').forEach(chip => {
            chip.addEventListener('click', (e) => {
                document.querySelectorAll('.category-chip').forEach(c => c.classList.remove('active'));
                e.target.classList.add('active');
                this.filterActivitiesByCategory(e.target.dataset.category);
            });
        });
    }

    async filterActivitiesByCategory(category) {
        try {
            const stop = this.findStopForDate(new Date(this.currentDate));
            if (!stop) return;

            const response = await fetch(`${this.apiBase}/activities?city_id=${stop.city.id}&category=${category}`, {
                credentials: 'include'
            });
            
            if (response.ok) {
                const activities = await response.json();
                this.renderActivitySuggestionsForStop(activities, stop.id);
            }
        } catch (error) {
            console.error('Error filtering activities:', error);
        }
    }

    async addActivityFromSearch(activityId) {
        const stop = this.findStopForDate(new Date(this.currentDate || new Date()));
        if (!stop) {
            this.showNotification('Please select a date first', 'warning');
            return;
        }

        try {
            const response = await fetch(`${this.apiBase}/stops/${stop.id}/activities`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                credentials: 'include',
                body: JSON.stringify({
                    activity_id: activityId,
                    scheduled_date: this.currentDate || new Date().toISOString().split('T')[0],
                    start_time: '10:00',
                    end_time: '12:00'
                })
            });

            if (response.ok) {
                this.showNotification('Activity added successfully!', 'success');
                this.loadTripData();
                this.closeModal('addActivityModal');
            }
        } catch (error) {
            this.showNotification('Error adding activity', 'error');
            console.error('Add activity error:', error);
        }
    }

    async addCustomActivity() {
        const stop = this.findStopForDate(new Date(this.currentDate || new Date()));
        if (!stop) {
            this.showNotification('Please select a date first', 'warning');
            return;
        }

        const name = document.getElementById('customActivityName').value;
        const cost = document.getElementById('customActivityCost').value;
        const category = document.getElementById('customActivityCategory').value;
        const time = document.getElementById('customActivityTime').value;

        if (!name) {
            this.showNotification('Please enter activity name', 'warning');
            return;
        }

        try {
            const response = await fetch(`${this.apiBase}/stops/${stop.id}/activities/custom`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                credentials: 'include',
                body: JSON.stringify({
                    name: name,
                    description: document.getElementById('customActivityDescription').value,
                    category: category,
                    estimated_cost: parseFloat(cost) || 0,
                    estimated_duration: 2,
                    scheduled_date: this.currentDate || new Date().toISOString().split('T')[0],
                    start_time: time ? `${time}:00` : null
                })
            });

            if (response.ok) {
                this.showNotification('Custom activity added!', 'success');
                this.loadTripData();
                this.closeModal('addActivityModal');
                this.resetCustomActivityForm();
            }
        } catch (error) {
            this.showNotification('Error adding custom activity', 'error');
            console.error('Add custom activity error:', error);
        }
    }

    resetCustomActivityForm() {
        document.getElementById('customActivityName').value = '';
        document.getElementById('customActivityCost').value = '';
        document.getElementById('customActivityDescription').value = '';
        document.getElementById('customActivityCategory').value = 'sightseeing';
        document.getElementById('customActivityTime').value = '';
    }

    async editActivity(activityId) {
        // For simplicity, show a prompt to edit cost
        const newCost = prompt('Enter new cost for this activity:', '0');
        if (newCost !== null) {
            try {
                const response = await fetch(`${this.apiBase}/stop-activities/${activityId}`, {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    credentials: 'include',
                    body: JSON.stringify({
                        actual_cost: parseFloat(newCost)
                    })
                });

                if (response.ok) {
                    this.showNotification('Activity updated!', 'success');
                    this.loadTripData();
                    this.loadBudgetData();
                }
            } catch (error) {
                this.showNotification('Error updating activity', 'error');
            }
        }
    }

    async removeActivity(activityId) {
        if (!confirm('Are you sure you want to remove this activity?')) return;

        try {
            const response = await fetch(`${this.apiBase}/stop-activities/${activityId}`, {
                method: 'DELETE',
                credentials: 'include'
            });

            if (response.ok) {
                this.showNotification('Activity removed', 'success');
                this.loadTripData();
                this.loadBudgetData();
            }
        } catch (error) {
            this.showNotification('Error removing activity', 'error');
        }
    }

    showAddStopModal() {
        const modal = document.getElementById('addStopModal');
        if (modal) {
            modal.style.display = 'block';
            this.loadAvailableCities();
        }
    }

    async loadAvailableCities() {
        try {
            const response = await fetch(`${this.apiBase}/cities/available?trip_id=${this.tripId}`, {
                credentials: 'include'
            });
            
            if (response.ok) {
                const cities = await response.json();
                this.renderAvailableCities(cities);
            }
        } catch (error) {
            console.error('Error loading cities:', error);
        }
    }

    renderAvailableCities(cities) {
        const container = document.getElementById('availableCities');
        if (!container) return;

        container.innerHTML = cities.map(city => `
            <div class="city-option" onclick="itinerary.selectCity(${city.id})">
                <div class="city-info">
                    <h5>${city.name}, ${city.country}</h5>
                    <p>Cost Index: ${city.cost_index} • Popularity: ${city.popularity_score}%</p>
                </div>
                <button class="btn btn-sm btn-primary">
                    <i class="fas fa-plus"></i> Add
                </button>
            </div>
        `).join('');
    }

    selectCity(cityId) {
        const modal = document.getElementById('addStopModal');
        if (modal) {
            modal.style.display = 'none';
        }

        // Show date selection modal
        this.selectedCityId = cityId;
        document.getElementById('stopDatesModal').style.display = 'block';
    }

    async addStop() {
        const arrivalDate = document.getElementById('stopArrivalDate').value;
        const departureDate = document.getElementById('stopDepartureDate').value;

        if (!arrivalDate || !departureDate) {
            this.showNotification('Please select arrival and departure dates', 'warning');
            return;
        }

        try {
            const response = await fetch(`${this.apiBase}/trips/${this.tripId}/stops`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                credentials: 'include',
                body: JSON.stringify({
                    city_id: this.selectedCityId,
                    arrival_date: arrivalDate,
                    departure_date: departureDate,
                    accommodation_budget: document.getElementById('stopAccommodationBudget').value || 0,
                    transport_budget: document.getElementById('stopTransportBudget').value || 0
                })
            });

            if (response.ok) {
                this.showNotification('Stop added successfully!', 'success');
                this.loadTripData();
                this.closeModal('stopDatesModal');
                this.resetStopForm();
            }
        } catch (error) {
            this.showNotification('Error adding stop', 'error');
            console.error('Add stop error:', error);
        }
    }

    resetStopForm() {
        document.getElementById('stopArrivalDate').value = '';
        document.getElementById('stopDepartureDate').value = '';
        document.getElementById('stopAccommodationBudget').value = '';
        document.getElementById('stopTransportBudget').value = '';
        this.selectedCityId = null;
    }

    async loadBudgetData() {
        try {
            const response = await fetch(`${this.apiBase}/trips/${this.tripId}/budget`, {
                credentials: 'include'
            });
            
            if (response.ok) {
                const budget = await response.json();
                this.renderBudgetSummary(budget);
            }
        } catch (error) {
            console.error('Error loading budget:', error);
        }
    }

    renderBudgetSummary(budget) {
        const container = document.getElementById('budgetSummary');
        if (!container) return;

        container.innerHTML = `
            <div class="budget-total">
                <h3>Total Estimated: $${budget.total_estimated.toFixed(2)}</h3>
                <p>$${budget.daily_average.toFixed(2)} per day average</p>
            </div>
            
            <div class="budget-breakdown">
                <div class="budget-category">
                    <div class="category-label">Accommodation</div>
                    <div class="category-amount">$${budget.accommodation.toFixed(2)}</div>
                    <div class="progress-bar">
                        <div class="progress-fill" style="width: ${(budget.accommodation / budget.total_estimated * 100) || 0}%"></div>
                    </div>
                </div>
                
                <div class="budget-category">
                    <div class="category-label">Transport</div>
                    <div class="category-amount">$${budget.transport.toFixed(2)}</div>
                    <div class="progress-bar">
                        <div class="progress-fill" style="width: ${(budget.transport / budget.total_estimated * 100) || 0}%"></div>
                    </div>
                </div>
                
                <div class="budget-category">
                    <div class="category-label">Activities</div>
                    <div class="category-amount">$${budget.activities.toFixed(2)}</div>
                    <div class="progress-bar">
                        <div class="progress-fill" style="width: ${(budget.activities / budget.total_estimated * 100) || 0}%"></div>
                    </div>
                </div>
                
                <div class="budget-category">
                    <div class="category-label">Meals</div>
                    <div class="category-amount">$${budget.meals.toFixed(2)}</div>
                    <div class="progress-bar">
                        <div class="progress-fill" style="width: ${(budget.meals / budget.total_estimated * 100) || 0}%"></div>
                    </div>
                </div>
            </div>
        `;
    }

    async saveItinerary() {
        this.showNotification('Itinerary saved!', 'success');
    }

    async shareTrip() {
        try {
            const response = await fetch(`${this.apiBase}/trips/${this.tripId}/share`, {
                method: 'POST',
                credentials: 'include'
            });
            
            if (response.ok) {
                const result = await response.json();
                const shareUrl = `${window.location.origin}/shared.html?code=${result.share_code}`;
                
                // Copy to clipboard
                await navigator.clipboard.writeText(shareUrl);
                this.showNotification('Share link copied to clipboard!', 'success');
                
                // Show share modal
                document.getElementById('shareUrl').value = shareUrl;
                document.getElementById('shareModal').style.display = 'block';
            }
        } catch (error) {
            this.showNotification('Error sharing trip', 'error');
            console.error('Share error:', error);
        }
    }

    switchView(view) {
        document.querySelectorAll('.view-toggle-btn').forEach(btn => {
            btn.classList.remove('active');
            if (btn.dataset.view === view) btn.classList.add('active');
        });

        document.querySelectorAll('.view-container').forEach(container => {
            container.style.display = 'none';
        });

        document.getElementById(`${view}View`).style.display = 'block';
    }

    renderTimeline() {
        const container = document.getElementById('timelineView');
        if (!container) return;

        container.innerHTML = `
            <div class="timeline">
                ${this.currentStops.map((stop, index) => `
                    <div class="timeline-stop">
                        <div class="timeline-marker">
                            <div class="marker-circle">${index + 1}</div>
                            <div class="marker-line"></div>
                        </div>
                        <div class="timeline-content">
                            <div class="timeline-header">
                                <h4>${stop.city.name}, ${stop.city.country}</h4>
                                <span class="timeline-dates">
                                    ${new Date(stop.arrival_date).toLocaleDateString()} - 
                                    ${new Date(stop.departure_date).toLocaleDateString()}
                                </span>
                            </div>
                            <div class="timeline-activities">
                                ${stop.activities && stop.activities.length > 0 ? 
                                    stop.activities.map(activity => `
                                        <div class="timeline-activity">
                                            <span class="activity-time">${activity.start_time || 'All day'}</span>
                                            <span class="activity-name">${activity.name}</span>
                                        </div>
                                    `).join('') : 
                                    '<p class="no-activities">No activities planned</p>'
                                }
                            </div>
                        </div>
                    </div>
                `).join('')}
            </div>
        `;
    }

    renderActivitySuggestions() {
        const container = document.getElementById('activitySuggestions');
        if (!container) return;

        // For demo, show sample suggestions
        container.innerHTML = `
            <h3>Activity Suggestions</h3>
            <div class="suggestions-grid">
                <div class="suggestion-card">
                    <div class="suggestion-icon">
                        <i class="fas fa-utensils"></i>
                    </div>
                    <h5>Food Tours</h5>
                    <p>Local culinary experiences</p>
                </div>
                <div class="suggestion-card">
                    <div class="suggestion-icon">
                        <i class="fas fa-landmark"></i>
                    </div>
                    <h5>Cultural Sites</h5>
                    <p>Museums & historical places</p>
                </div>
                <div class="suggestion-card">
                    <div class="suggestion-icon">
                        <i class="fas fa-hiking"></i>
                    </div>
                    <h5>Outdoor Activities</h5>
                    <p>Hiking & nature walks</p>
                </div>
            </div>
        `;
    }

    renderActivitySuggestionsForStop(activities, stopId) {
        const container = document.getElementById('activitySuggestionsList');
        if (!container) return;

        if (!activities || activities.length === 0) {
            container.innerHTML = '<p>No activities found for this category</p>';
            return;
        }

        container.innerHTML = activities.map(activity => `
            <div class="suggestion-item">
                <div class="suggestion-info">
                    <h5>${activity.name}</h5>
                    <p>${activity.category} • ${activity.estimated_duration}h • $${activity.estimated_cost}</p>
                    <p class="suggestion-description">${activity.description?.substring(0, 80)}...</p>
                </div>
                <button class="btn btn-sm btn-primary" onclick="itinerary.addActivityToCurrentStop(${activity.id})">
                    Add
                </button>
            </div>
        `).join('');
    }

    closeModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) {
            modal.style.display = 'none';
        }
    }

    showNotification(message, type = 'info') {
        // Create notification element
        const notification = document.createElement('div');
        notification.className = `notification notification-${type}`;
        notification.innerHTML = `
            <div class="notification-content">
                <i class="fas fa-${type === 'success' ? 'check-circle' : 'exclamation-circle'}"></i>
                <span>${message}</span>
            </div>
            <button class="notification-close" onclick="this.parentElement.remove()">&times;</button>
        `;

        // Add to page
        document.body.appendChild(notification);

        // Auto remove after 3 seconds
        setTimeout(() => {
            if (notification.parentNode) {
                notification.remove();
            }
        }, 3000);
    }

    showError(message) {
        const container = document.querySelector('.main-content');
        if (container) {
            container.innerHTML = `
                <div class="error-state">
                    <i class="fas fa-exclamation-triangle fa-3x"></i>
                    <h2>Error Loading Trip</h2>
                    <p>${message}</p>
                    <button class="btn btn-primary" onclick="window.location.href='my-trips.html'">
                        <i class="fas fa-arrow-left"></i> Back to My Trips
                    </button>
                </div>
            `;
        }
    }
}

// Initialize itinerary manager
let itinerary;
document.addEventListener('DOMContentLoaded', () => {
    itinerary = new ItineraryManager();
});

// Global functions for HTML onclick handlers
function addCustomActivity() {
    itinerary.addCustomActivity();
}

function saveStop() {
    itinerary.addStop();
}