async function fetchWeather() {
  const searchInput = document.getElementById("search").value.trim();

  const weatherDataSection = document.getElementById("weather-data");

  weatherDataSection.style.display = "block";

  const apiKey = "ac9551e1f779ddcf0c45c190de846757";

  if (searchInput === "") {
    weatherDataSection.innerHTML = `
            <div>
                <h2>Empty Input!</h2>
                <p>Please enter a valid city name.</p>
            </div>
        `;
    return;
  }

  try {
    // Get coordinates
    const geocodeURL = `https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(searchInput)}&limit=1&appid=${apiKey}`;

    const geoResponse = await fetch(geocodeURL);

    if (!geoResponse.ok) {
      throw new Error("Failed to fetch location");
    }

    const geoData = await geoResponse.json();

    if (geoData.length === 0) {
      weatherDataSection.innerHTML = `
                <div>
                    <h2>City Not Found</h2>
                    <p>Please enter a valid city name.</p>
                </div>
            `;
      return;
    }

    const lat = geoData[0].lat;
    const lon = geoData[0].lon;

    // Get weather
    const weatherURL = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&units=metric&appid=${apiKey}`;

    const weatherResponse = await fetch(weatherURL);

    if (!weatherResponse.ok) {
      throw new Error("Failed to fetch weather");
    }

    const data = await weatherResponse.json();

    weatherDataSection.style.display = "flex";

    weatherDataSection.innerHTML = `
            <img
                src="https://openweathermap.org/img/wn/${data.weather[0].icon}@2x.png"
                alt="${data.weather[0].description}"
                width="100"
            />

            <div>
                <h2>${data.name}</h2>

                <p>
                    <strong>Temperature:</strong>
                    ${Math.round(data.main.temp)}°C
                </p>

                <p>
                    <strong>Weather:</strong>
                    ${data.weather[0].description}
                </p>

                <p>
                    <strong>Humidity:</strong>
                    ${data.main.humidity}%
                </p>

                <p>
                    <strong>Wind Speed:</strong>
                    ${data.wind.speed} m/s
                </p>
            </div>
        `;

    document.getElementById("search").value = "";
  } catch (error) {
    weatherDataSection.innerHTML = `
            <div>
                <h2>Error</h2>
                <p>${error.message}</p>
            </div>
        `;
  }
}
