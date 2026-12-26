// Which district a delivery place is in. Couriers mix districts, cities and
// areas ("Chitwan", "Butwal", "Kathmandu Inside Ring Road"), and spell some of
// them several ways. Add a place here when the Data page lists it as not on
// the map.

import { DISTRICTS } from './nepalDistricts'

const TOWNS: Record<string, string[]> = {
  Banke: ['nepalgunj', 'nepalganj', 'nepaljung', 'kohalpur'],
  Bara: ['simara', 'kalaiya', 'jeetpur', 'jitpur', 'nijgadh'],
  Baglung: ['burtibang'],
  Bardiya: ['gulariya', 'rajapur'],
  Bhaktapur: ['thimi', 'suryabinayak'],
  Chitwan: ['chitawan', 'bharatpur', 'narayangarh', 'narayanghat', 'narayangadh', 'sauraha', 'tandi', 'ratnanagar', 'parsa chitwan'],
  Dailekh: ['narayan municipality'],
  Dang: ['ghorahi', 'tulsipur', 'lamahi'],
  Dhading: ['dhading besi', 'dhadingbesi', 'gajuri', 'malekhu'],
  Dhankuta: ['hile'],
  Dhanusha: ['dhanusa', 'janakpur', 'janakpurdham', 'dhalkebar'],
  Dolakha: ['charikot', 'jiri'],
  Gorkha: ['palungtar'],
  Gulmi: ['tamghas'],
  Jhapa: ['birtamod', 'birtamode', 'bhadrapur', 'damak', 'kakarbhitta', 'kakarvitta', 'surunga', 'urlabari jhapa'],
  Kailali: ['dhangadhi', 'dhangadi', 'tikapur', 'attariya', 'lamki'],
  Kanchanpur: ['mahendranagar', 'bhimdatta'],
  Kapilvastu: ['kapilbastu', 'taulihawa', 'chandrauta'],
  Kaski: ['pokhara', 'lekhnath'],
  Kathmandu: ['pharping', 'kirtipur', 'budhanilkantha', 'tokha', 'sankhu'],
  Kavrepalanchok: ['kavre', 'kavrepalanchowk', 'banepa', 'banepal', 'dhulikhel', 'panauti', 'panchkhal'],
  Khotang: ['diktel'],
  Lalitpur: ['patan', 'godawari', 'lubhu'],
  Lamjung: ['besisahar', 'besishahar'],
  Mahottari: ['bardibas', 'jaleshwar'],
  Makwanpur: ['makawanpur', 'hetauda'],
  Morang: ['biratnagar', 'urlabari', 'belbari', 'pathari', 'sundar haraicha'],
  Mugu: ['gamgadi', 'gamgadhi'],
  Mustang: ['jomsom'],
  Myagdi: ['beni'],
  // Couriers still use the old name for what is left after Nawalpur split off.
  'Nawalparasi West': ['nawalparasi', 'parasi', 'sunwal', 'bardaghat', 'ramgram'],
  Nawalpur: ['daldale', 'kawasoti', 'gaindakot', 'nawalparasi east'],
  Nuwakot: ['trishuli', 'bidur'],
  Palpa: ['tansen'],
  Panchthar: ['phidim', 'panchthar'],
  Parbat: ['kusma', 'kushma'],
  Parsa: ['birgunj', 'birganj'],
  Ramechhap: ['manthali'],
  Rasuwa: ['dhunche'],
  Rautahat: ['gaur', 'chandrapur', 'chandranigahapur'],
  Rupandehi: ['butwal', 'bhairahawa', 'bhairawa', 'siddharthanagar', 'tilottama', 'devadaha', 'devdaha', 'manigram', 'lumbini'],
  Sankhuwasabha: ['khandbari'],
  Saptari: ['rajbiraj'],
  Sarlahi: ['malangwa', 'lalbandi', 'hariwan', 'barahathawa'],
  Sindhuli: ['sindhulimadi', 'kamalamai'],
  Sindhupalchok: ['sindhupalchowk', 'chautara', 'melamchi', 'barhabise'],
  Siraha: ['lahan', 'golbazar', 'mirchaiya'],
  Solukhumbu: ['salleri', 'lukla'],
  Sunsari: ['itahari', 'dharan', 'inaruwa', 'duhabi', 'jhumka'],
  Surkhet: ['birendranagar'],
  Syangja: ['putalibazar', 'waling', 'galyang'],
  Tanahun: ['tanahu', 'damauli', 'abukhaireni', 'aabukhaireni', 'dumre', 'bandipur', 'byas'],
  Terhathum: ['tehrathum', 'myanglung'],
  Udayapur: ['gaighat', 'katari', 'triyuga'],
}

function words(name: string): string {
  return name.toLowerCase().replace(/[^a-z]+/g, ' ').trim()
}

const DISTRICT_OF = new Map<string, string>()
for (const { name } of DISTRICTS) DISTRICT_OF.set(words(name), name)
for (const [district, towns] of Object.entries(TOWNS)) for (const town of towns) DISTRICT_OF.set(words(town), district)

// The longest known name inside the place wins, so "Parsa Chitwan" is in
// Chitwan. Null when nothing matches.
export function districtOf(place: string): string | null {
  const text = words(place)
  const exact = DISTRICT_OF.get(text)
  if (exact) return exact
  let best = ''
  for (const known of DISTRICT_OF.keys()) if (known.length > best.length && ` ${text} `.includes(` ${known} `)) best = known
  return best ? DISTRICT_OF.get(best)! : null
}
