/* ================== js/services/mealService.js ================== */

const MEAL_POOLS = {
  vegano: ['Curry de garbanzos con arroz','Tofu salteado con verduras de estación','Ensalada tibia de lentejas y limón'],
  vegetariano: ['Tortilla de verduras con queso','Garbanzos guisados con arroz','Bowl de quinoa, palta y huevo'],
  proteina: ['Pechuga de pollo con arroz y brócoli','Atún con huevo duro y palta','Carne magra a la plancha con ensalada'],
  bajoCarbo: ['Ensalada de pollo con palta y aceite de oliva','Salmón con espárragos al vapor','Huevos revueltos con verduras salteadas'],
  deficit: ['Ensalada con pollo a la plancha y poco aceite','Sopa de verduras con un huevo','Pescado al vapor con ensalada'],
  general: ['Arroz con pollo y verduras salteadas','Lentejas guisadas con ensalada fresca','Pescado o huevo con papas y ensalada'],
  frio: ['Cazuela o guiso caliente de la casa','Sopa de verduras con legumbres','Charquicán con carne o proteína a elección'],
  calor: ['Ensalada fresca con pollo o atún','Wrap frío de pollo y verduras','Ceviche o tartar de pescado'],
  lluvia: ['Sopa o crema reconfortante con proteína','Guiso casero caliente','Arroz caldoso con pollo'],
  entrenamiento: ['Arroz con pollo y palta (carbos + proteína post-entreno)','Pasta integral con atún','Batido casero con plátano y avena'],
};

const INGREDIENTS = {
  'Curry de garbanzos con arroz':['Garbanzos','Arroz','Cebolla','Curry en polvo','Leche de coco'],
  'Tofu salteado con verduras de estación':['Tofu','Verduras mixtas','Salsa de soya'],
  'Ensalada tibia de lentejas y limón':['Lentejas','Limón','Aceite de oliva','Verduras frescas'],
  'Tortilla de verduras con queso':['Huevos','Verduras mixtas','Queso'],
  'Garbanzos guisados con arroz':['Garbanzos','Arroz','Tomate','Cebolla'],
  'Bowl de quinoa, palta y huevo':['Quinoa','Palta','Huevos'],
  'Pechuga de pollo con arroz y brócoli':['Pechuga de pollo','Arroz','Brócoli'],
  'Atún con huevo duro y palta':['Atún en lata','Huevos','Palta'],
  'Carne magra a la plancha con ensalada':['Carne magra','Lechuga','Tomate'],
  'Ensalada de pollo con palta y aceite de oliva':['Pollo','Palta','Aceite de oliva','Lechuga'],
  'Salmón con espárragos al vapor':['Salmón','Espárragos'],
  'Huevos revueltos con verduras salteadas':['Huevos','Verduras mixtas'],
  'Ensalada con pollo a la plancha y poco aceite':['Pollo','Lechuga','Tomate'],
  'Sopa de verduras con un huevo':['Verduras para sopa','Huevos'],
  'Pescado al vapor con ensalada':['Pescado','Lechuga','Tomate'],
  'Arroz con pollo y verduras salteadas':['Arroz','Pollo','Verduras mixtas'],
  'Lentejas guisadas con ensalada fresca':['Lentejas','Verduras frescas'],
  'Pescado o huevo con papas y ensalada':['Pescado o huevos','Papas','Lechuga'],
  'Cazuela o guiso caliente de la casa':['Carne o pollo','Papas','Zapallo','Choclo'],
  'Sopa de verduras con legumbres':['Legumbres','Verduras para sopa'],
  'Charquicán con carne o proteína a elección':['Zapallo','Papas','Choclo','Carne o proteína'],
  'Ensalada fresca con pollo o atún':['Pollo o atún','Lechuga','Tomate','Pepino'],
  'Wrap frío de pollo y verduras':['Tortillas de trigo','Pollo','Verduras frescas'],
  'Ceviche o tartar de pescado':['Pescado fresco','Limón','Cebolla morada','Cilantro'],
  'Sopa o crema reconfortante con proteína':['Verduras para crema','Proteína a elección'],
  'Guiso casero caliente':['Carne o pollo','Papas','Verduras'],
  'Arroz caldoso con pollo':['Arroz','Pollo','Caldo'],
  'Arroz con pollo y palta (carbos + proteína post-entreno)':['Arroz','Pollo','Palta'],
  'Pasta integral con atún':['Pasta integral','Atún en lata'],
  'Batido casero con plátano y avena':['Plátano','Avena','Leche o bebida vegetal'],
};

export function todayHasTraining(state, todayDayName){
  return state.schedule.some(s=>s.dias.includes(todayDayName) && s.type==='entrenamiento');
}

export function pickMealSuggestions(text, daily, weather, hasTrainingToday){
  text = (text||'').toLowerCase();
  const has = (...w)=> w.some(x=>text.includes(x));
  let tags = [];
  if(has('vegano','vegana')) tags.push('vegano');
  else if(has('vegetarian')) tags.push('vegetariano');
  if(has('proteína','proteina','bulk','volumen','músculo','musculo')) tags.push('proteina');
  if(has('bajo en carbo','sin carbo','keto','low carb')) tags.push('bajoCarbo');
  if(has('ayuno','definicion','definición','bajar de peso','deficit','déficit')) tags.push('deficit');
  if(weather){
    if(weather.condition==='lluvia' || weather.condition==='tormenta') tags.push('lluvia');
    else if(weather.season==='invierno' || weather.temp<14) tags.push('frio');
    else if(weather.season==='verano' || weather.temp>26) tags.push('calor');
  }
  if(hasTrainingToday) tags.push('entrenamiento');
  if(tags.length===0) tags.push('general');
  tags = [...new Set(tags)];
  let combined = [];
  tags.forEach(t=>{ if(MEAL_POOLS[t]) combined.push(MEAL_POOLS[t][0]); });
  let i=1;
  while(combined.length<3 && i<5){
    tags.forEach(t=>{ if(MEAL_POOLS[t] && MEAL_POOLS[t][i] && combined.length<3) combined.push(MEAL_POOLS[t][i]); });
    if(combined.length<3) MEAL_POOLS.general.forEach(g=>{ if(combined.length<3 && !combined.includes(g)) combined.push(g); });
    i++;
  }
  combined = [...new Set(combined)].slice(0,3);
  const tier = daily<=2000 ? ' (versión económica: ajusta porciones o cambia la proteína por huevo/legumbres)' : '';
  return { bank: combined, tier, tags };
}

export function buildShoppingList(bank, weeklyBudget){
  let items = new Set();
  bank.forEach(dish=> (INGREDIENTS[dish]||[]).forEach(ing=>items.add(ing)));
  return { items: Array.from(items), weeklyBudget };
}
