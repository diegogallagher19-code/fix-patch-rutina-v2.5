/* ================== js/services/weatherService.js ================== */

const WEATHER_ICON = {despejado:'☀️', nublado:'☁️', niebla:'🌫️', lluvia:'🌧️', nieve:'❄️', tormenta:'⛈️'};
export { WEATHER_ICON };

export function mapWeatherCondition(code){
  if(code===0) return 'despejado';
  if([1,2,3].includes(code)) return 'nublado';
  if([45,48].includes(code)) return 'niebla';
  if([51,53,55,56,57,61,63,65,66,67,80,81,82].includes(code)) return 'lluvia';
  if([71,73,75,77,85,86].includes(code)) return 'nieve';
  if([95,96,99].includes(code)) return 'tormenta';
  return 'nublado';
}

export function getSeason(lat, date){
  const month = date.getMonth()+1;
  const south = lat < 0;
  const sets = south
    ? {verano:[12,1,2], otoño:[3,4,5], invierno:[6,7,8], primavera:[9,10,11]}
    : {invierno:[12,1,2], primavera:[3,4,5], verano:[6,7,8], otoño:[9,10,11]};
  return Object.keys(sets).find(s=>sets[s].includes(month)) || 'primavera';
}

/** Pide la ubicación y consulta open-meteo. Llama a onResult(weatherObj)
 *  si todo sale bien; si no hay permiso o internet, no hace nada y la
 *  app sigue funcionando con el último clima guardado. */
export function fetchWeather(onResult){
  if(!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(async (pos)=>{
    const {latitude, longitude} = pos.coords;
    try{
      const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,weather_code&timezone=auto`);
      const data = await res.json();
      const code = data.current.weather_code;
      const weather = {
        temp: Math.round(data.current.temperature_2m),
        condition: mapWeatherCondition(code),
        season: getSeason(latitude, new Date()),
        lat: latitude, lon: longitude,
        fetchedAt: Date.now()
      };
      onResult(weather);
    }catch(e){ /* sin internet: se mantiene el último clima guardado */ }
  }, ()=>{ /* permiso denegado: la app sigue funcionando sin clima automático */ }, {timeout:8000, maximumAge:3600000});
}
