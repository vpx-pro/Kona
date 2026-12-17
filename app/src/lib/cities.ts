import type { LatLng } from './types';

export type City = LatLng & { name: string };

// Phones refuse place search without location permission, so the main cities are built in:
// anyone can choose one, with location off and no internet. City centres, to about a kilometre.
const LIST: [string, number, number][] = [
  ['Agra', 27.18, 78.01], ['Ahmedabad', 23.02, 72.57], ['Ajmer', 26.45, 74.64], ['Aligarh', 27.89, 78.08],
  ['Allahabad', 25.44, 81.85], ['Almora', 29.6, 79.66], ['Amritsar', 31.63, 74.87], ['Aurangabad', 19.88, 75.34],
  ['Bangalore', 12.97, 77.59], ['Bareilly', 28.37, 79.43], ['Bengaluru', 12.97, 77.59], ['Bhopal', 23.26, 77.41],
  ['Bhubaneswar', 20.3, 85.82], ['Bikaner', 28.02, 73.31], ['Chandigarh', 30.73, 76.78], ['Chennai', 13.08, 80.27],
  ['Coimbatore', 11.02, 76.96], ['Cuttack', 20.46, 85.88], ['Darjeeling', 27.04, 88.26], ['Dehradun', 30.32, 78.03],
  ['Delhi', 28.64, 77.22], ['Dhanbad', 23.8, 86.43], ['Dharamshala', 32.22, 76.32], ['Faridabad', 28.41, 77.31],
  ['Gangtok', 27.33, 88.61], ['Gaya', 24.79, 85.0], ['Ghaziabad', 28.67, 77.45], ['Gorakhpur', 26.76, 83.37],
  ['Guntur', 16.31, 80.44], ['Gurgaon', 28.46, 77.03], ['Gurugram', 28.46, 77.03], ['Guwahati', 26.14, 91.74],
  ['Gwalior', 26.22, 78.18], ['Haldwani', 29.22, 79.51], ['Haridwar', 29.95, 78.16], ['Hubli', 15.36, 75.12],
  ['Hyderabad', 17.39, 78.49], ['Imphal', 24.82, 93.94], ['Indore', 22.72, 75.86], ['Jabalpur', 23.18, 79.99],
  ['Jaipur', 26.91, 75.79], ['Jaisalmer', 26.92, 70.91], ['Jalandhar', 31.33, 75.58], ['Jammu', 32.73, 74.86],
  ['Jamshedpur', 22.8, 86.2], ['Jhansi', 25.45, 78.57], ['Jodhpur', 26.24, 73.02], ['Kanpur', 26.45, 80.33],
  ['Kochi', 9.97, 76.28], ['Kolhapur', 16.7, 74.24], ['Kolkata', 22.57, 88.36], ['Kota', 25.21, 75.86],
  ['Kozhikode', 11.26, 75.78], ['Leh', 34.16, 77.58], ['Lucknow', 26.85, 80.95], ['Ludhiana', 30.9, 75.86],
  ['Madurai', 9.93, 78.12], ['Manali', 32.24, 77.19], ['Mangalore', 12.91, 74.86], ['Mathura', 27.49, 77.67],
  ['Meerut', 28.98, 77.71], ['Moradabad', 28.84, 78.77], ['Mumbai', 19.08, 72.88], ['Mussoorie', 30.46, 78.07],
  ['Mysuru', 12.3, 76.64], ['Nagpur', 21.15, 79.09], ['Nainital', 29.38, 79.46], ['Nashik', 20.0, 73.79],
  ['Navi Mumbai', 19.03, 73.03], ['New Delhi', 28.61, 77.21], ['Noida', 28.57, 77.33], ['Panaji', 15.49, 73.83],
  ['Patna', 25.59, 85.14], ['Prayagraj', 25.44, 81.85], ['Puducherry', 11.93, 79.83], ['Pune', 18.52, 73.86],
  ['Puri', 19.81, 85.83], ['Pushkar', 26.49, 74.55], ['Raipur', 21.25, 81.63], ['Rajkot', 22.3, 70.8],
  ['Ranchi', 23.34, 85.31], ['Rishikesh', 30.12, 78.32], ['Roorkee', 29.87, 77.89], ['Shillong', 25.58, 91.89],
  ['Shimla', 31.1, 77.17], ['Siliguri', 26.73, 88.4], ['Srinagar', 34.08, 74.8], ['Surat', 21.17, 72.83],
  ['Thane', 19.22, 72.98], ['Thiruvananthapuram', 8.52, 76.94], ['Tirupati', 13.63, 79.42], ['Udaipur', 24.58, 73.71],
  ['Ujjain', 23.18, 75.78], ['Vadodara', 22.31, 73.18], ['Varanasi', 25.32, 82.97], ['Vijayawada', 16.51, 80.65],
  ['Visakhapatnam', 17.69, 83.22], ['Vrindavan', 27.58, 77.7], ['Warangal', 17.97, 79.59],
];

const CITIES: City[] = LIST.map(([name, latitude, longitude]) => ({ name, latitude, longitude }));

/** Cities to suggest while someone is typing. */
export function suggestCities(query: string): City[] {
  const q = query.trim().toLowerCase();
  return q.length < 2 ? [] : CITIES.filter((c) => c.name.toLowerCase().startsWith(q)).slice(0, 4);
}

/** The city mentioned in something like "Tapovan, Rishikesh". The longest name wins, so "Navi Mumbai" isn't "Mumbai". */
export function cityIn(query: string): City | null {
  const words = ` ${query.toLowerCase().replace(/[^a-z]+/g, ' ')} `;
  return CITIES.filter((c) => words.includes(` ${c.name.toLowerCase()} `)).sort((a, b) => b.name.length - a.name.length)[0] ?? null;
}
