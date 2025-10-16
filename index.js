// Main entry point for the application
// This file serves as the main entry point and imports the server

// Import the server
const app = require('./server');

// Start the server if this file is run directly
if (require.main === module) {
    const PORT = process.env.PORT || 3000;
    app.listen(PORT, () => {
        console.log(`Z-5 X AI Chat server running on port ${PORT}`);
        console.log(`Access the application at: http://localhost:${PORT}`);
    });
}

module.exports = app;