// Simple test script to debug golf course API issues
// Run this in browser console or Node.js to test the API directly

const API_KEY = process.env.GOLFCOURSE_API_KEY;
const API_BASE_URL = 'https://api.golfcourseapi.com/v1';

async function testGolfCourseAPI(searchTerm = 'Heron Lakes') {
    try {
        console.log('Testing Golf Course API...');
        console.log('Search term:', searchTerm);
        
        const url = new URL(`${API_BASE_URL}/search`);
        url.searchParams.append('search_query', searchTerm);
        
        console.log('Request URL:', url.toString());
        
        const headers = {
            'Accept': 'application/json',
            'Content-Type': 'application/json',
            'Authorization': `Key ${API_KEY}`
        };
        
        console.log('Request headers:', {
            Accept: headers.Accept,
            'Content-Type': headers['Content-Type'],
            Authorization: '***HIDDEN***'
        });
        
        const response = await fetch(url.toString(), {
            method: 'GET',
            headers: headers
        });
        
        console.log('Response status:', response.status, response.statusText);
        console.log('Response headers:', Object.fromEntries(response.headers.entries()));
        
        if (!response.ok) {
            const errorText = await response.text();
            console.error('API Error Response:', errorText);
            return { error: `${response.status}: ${errorText}` };
        }
        
        const data = await response.json();
        console.log('Success! Found courses:', data.courses?.length || 0);
        console.log('Sample course data:', data.courses?.[0]);
        
        return data;
        
    } catch (error) {
        console.error('Network/Parse Error:', error);
        return { error: error.message };
    }
}

// Test different search terms
async function runTests() {
    console.log('=== Testing Golf Course API ===');
    
    const testTerms = ['Heron Lakes', 'Portland', 'Oregon', 'Pebble Beach'];
    
    for (const term of testTerms) {
        console.log(`\n--- Testing search term: "${term}" ---`);
        const result = await testGolfCourseAPI(term);
        
        if (result.error) {
            console.error(`❌ Failed for "${term}":`, result.error);
        } else {
            console.log(`✅ Success for "${term}": Found ${result.courses?.length || 0} courses`);
        }
        
        // Wait a bit between requests to avoid rate limiting
        await new Promise(resolve => setTimeout(resolve, 1000));
    }
}

// Run the tests
if (typeof window !== 'undefined') {
    // Browser environment
    console.log('Run: testGolfCourseAPI("your search term") or runTests()');
    window.testGolfCourseAPI = testGolfCourseAPI;
    window.runTests = runTests;
} else {
    // Node.js environment
    runTests();
}
