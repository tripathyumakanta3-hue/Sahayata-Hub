import lowTrafficRoadImg from '../assets/images/traffic_low_road_1795283469445.jpg';
import heavyJunctionJamImg from '../assets/images/traffic_heavy_jam_1795283469584.jpg';
import ambulanceApproachingImg from '../assets/images/traffic_ambulance_lane_1795283468934.jpg';
import safetyCheckRiderImg from '../assets/images/traffic_safety_check_1795283590432.jpg';
import type {
  TrafficBusRoute,
  TrafficCongestionLevel,
  TrafficDensityAnalysis,
  TrafficDirection,
  TrafficIncident,
  TrafficSafetyAnalysis,
} from '../types';

const STORAGE_KEY_INCIDENTS = 'sahayata_hub_traffic_incidents_v1';
const STORAGE_KEY_BUS_ROUTES = 'sahayata_hub_traffic_bus_routes_v1';

export interface TrafficDensitySampleScenario {
  id: 'low_traffic' | 'heavy_jam' | 'ambulance_approaching';
  titleEn: string;
  titleOr: string;
  subtitleEn: string;
  subtitleOr: string;
  imageUrl: string;
  fallbackAnalysisEn: TrafficDensityAnalysis;
  fallbackAnalysisOr: TrafficDensityAnalysis;
}

export const TRAFFIC_DENSITY_SAMPLES: TrafficDensitySampleScenario[] = [
  {
    id: 'low_traffic',
    titleEn: 'Low Traffic',
    titleOr: 'କମ୍ ଟ୍ରାଫିକ୍',
    subtitleEn: 'Open arterial road · Smooth 15s cycle',
    subtitleOr: 'ଖୋଲା ମୁଖ୍ୟ ରାସ୍ତା · ୧୫ ସେକେଣ୍ଡ୍ ସବୁଜ ସିଗ୍ନାଲ୍',
    imageUrl: lowTrafficRoadImg,
    fallbackAnalysisEn: {
      twoWheelers: 2,
      carsAndAutos: 3,
      busesAndTrucks: 0,
      emergencyVehicles: 0,
      totalVehicles: 5,
      emergencyType: 'NONE',
      congestionLevel: 'LOW',
      recommendedGreenSeconds: 15,
      confidencePercent: 95,
      sceneSummary: 'Light traffic flow with 2 helmeted two-wheelers, 2 passenger cars, and 1 auto-rickshaw moving smoothly along a clear arterial corridor.',
      signalAdvisory: 'Assign compact 15s Green phase to avoid idling on perpendicular approaches.',
      spokenSummary: 'Low traffic detected with 5 vehicles. Smart signal assigned a 15 second green light.',
      sourceEngine: 'LOCAL_SIMULATION',
    },
    fallbackAnalysisOr: {
      twoWheelers: 2,
      carsAndAutos: 3,
      busesAndTrucks: 0,
      emergencyVehicles: 0,
      totalVehicles: 5,
      emergencyType: 'NONE',
      congestionLevel: 'LOW',
      recommendedGreenSeconds: 15,
      confidencePercent: 95,
      sceneSummary: 'ମୁଖ୍ୟ ରାସ୍ତାରେ କମ୍ ଭିଡ଼ ଅଛି — ୨ଟି ଦୁଇଚକିଆ, ୨ଟି କାର ଏବଂ ୧ଟି ଅଟୋ ସୁରୁଖୁରୁରେ ଚାଲୁଛି।',
      signalAdvisory: 'ଅନ୍ୟ ଲେନ୍ ପାଇଁ ସମୟ ବଞ୍ଚାଇବାକୁ ଏହି ଲେନ୍‌କୁ ୧୫ ସେକେଣ୍ଡ୍ ସବୁଜ ସିଗ୍ନାଲ୍ ଦିଆଯାଇଛି।',
      spokenSummary: 'କମ୍ ଟ୍ରାଫିକ୍ ଚିହ୍ନଟ ହୋଇଛି। ମୋଟ ୫ଟି ଯାନ ପାଇଁ ୧୫ ସେକେଣ୍ଡ୍ ସବୁଜ ସିଗ୍ନାଲ୍ ସେଟ୍ ହୋଇଛି।',
      sourceEngine: 'LOCAL_SIMULATION',
    },
  },
  {
    id: 'heavy_jam',
    titleEn: 'Heavy Junction Jam',
    titleOr: 'ଭୀଷଣ ଛକ ଜାମ',
    subtitleEn: 'Bumper-to-bumper junction · Extended 60s green',
    subtitleOr: 'ଛକରେ ଅତ୍ୟଧିକ ଭିଡ଼ · ୬୦ ସେକେଣ୍ଡ୍ ସବୁଜ ସିଗ୍ନାଲ୍',
    imageUrl: heavyJunctionJamImg,
    fallbackAnalysisEn: {
      twoWheelers: 14,
      carsAndAutos: 16,
      busesAndTrucks: 4,
      emergencyVehicles: 0,
      totalVehicles: 34,
      emergencyType: 'NONE',
      congestionLevel: 'CRITICAL',
      recommendedGreenSeconds: 60,
      confidencePercent: 94,
      sceneSummary: 'Severe 4-way junction congestion with 14 two-wheelers, 16 cars and auto-rickshaws, and 4 heavy buses/trucks queued tightly past the stop line.',
      signalAdvisory: 'Extend active lane Green phase to 60s and stagger cross-traffic to clear queue spillover.',
      spokenSummary: 'Critical junction jam detected with 34 vehicles including 4 buses and trucks. Green light extended to 60 seconds.',
      sourceEngine: 'LOCAL_SIMULATION',
    },
    fallbackAnalysisOr: {
      twoWheelers: 14,
      carsAndAutos: 16,
      busesAndTrucks: 4,
      emergencyVehicles: 0,
      totalVehicles: 34,
      emergencyType: 'NONE',
      congestionLevel: 'CRITICAL',
      recommendedGreenSeconds: 60,
      confidencePercent: 94,
      sceneSummary: 'ଛକରେ ଅତ୍ୟଧିକ ଭିଡ଼ ରହିଛି — ୧୪ଟି ବାଇକ୍, ୧୬ଟି କାର/ଅଟୋ ଏବଂ ୪ଟି ବସ୍/ଟ୍ରକ୍ ଜାମରେ ଅଟକିଛନ୍ତି।',
      signalAdvisory: 'ଭିଡ଼ ହଟାଇବା ପାଇଁ ଏହି ଲେନ୍‌ର ସବୁଜ ସିଗ୍ନାଲ୍ ୬୦ ସେକେଣ୍ଡ୍ ପର୍ଯ୍ୟନ୍ତ ବଢ଼ାଯାଇଛି।',
      spokenSummary: 'ଛକରେ ଭୀଷଣ ଟ୍ରାଫିକ୍ ଜାମ ଚିହ୍ନଟ ହୋଇଛି। ମୋଟ ୩୪ଟି ଯାନ ପାଇଁ ସବୁଜ ସିଗ୍ନାଲ୍ ୬୦ ସେକେଣ୍ଡ୍ କରାଯାଇଛି।',
      sourceEngine: 'LOCAL_SIMULATION',
    },
  },
  {
    id: 'ambulance_approaching',
    titleEn: 'Ambulance Approaching',
    titleOr: 'ଆମ୍ବୁଲାନ୍ସ ଆସୁଛି',
    subtitleEn: 'Priority beacon detected · Instant Green Corridor',
    subtitleOr: 'ଜରୁରୀକାଳୀନ ଯାନ ଚିହ୍ନଟ · ତୁରନ୍ତ ଗ୍ରୀନ୍ କରିଡର୍',
    imageUrl: ambulanceApproachingImg,
    fallbackAnalysisEn: {
      twoWheelers: 5,
      carsAndAutos: 6,
      busesAndTrucks: 1,
      emergencyVehicles: 1,
      totalVehicles: 13,
      emergencyType: 'AMBULANCE',
      congestionLevel: 'HIGH',
      recommendedGreenSeconds: 45,
      confidencePercent: 97,
      sceneSummary: 'Active 108 emergency ambulance with flashing beacons approaching through the center lane while surrounding commuters yield.',
      signalAdvisory: 'EMERGENCY OVERRIDE: Lock immediate Green Corridor for approaching lane and hold cross-traffic RED.',
      spokenSummary: 'Emergency ambulance detected! Switching immediately to Green Corridor priority mode and holding all cross lanes red.',
      sourceEngine: 'LOCAL_SIMULATION',
    },
    fallbackAnalysisOr: {
      twoWheelers: 5,
      carsAndAutos: 6,
      busesAndTrucks: 1,
      emergencyVehicles: 1,
      totalVehicles: 13,
      emergencyType: 'AMBULANCE',
      congestionLevel: 'HIGH',
      recommendedGreenSeconds: 45,
      confidencePercent: 97,
      sceneSummary: 'ମଝି ଲେନ୍‌ରେ ଲାଇଟ୍ ଜଳାଇ ଏକ ୧୦୮ ଜରୁରୀକାଳୀନ ଆମ୍ବୁଲାନ୍ସ ଦ୍ରୁତ ଗତିରେ ଆଗକୁ ଆସୁଛି।',
      signalAdvisory: 'ଜରୁରୀକାଳୀନ ଓଭରରାଇଡ୍: ଆମ୍ବୁଲାନ୍ସ ଲେନ୍ ପାଇଁ ତୁରନ୍ତ ଗ୍ରୀନ୍ କରିଡର୍ ଖୋଲାଯାଇଛି ଏବଂ ଅନ୍ୟ ଲେନ୍ ଲାଲ୍ ରଖାଯାଇଛି।',
      spokenSummary: 'ଜରୁରୀକାଳୀନ ଆମ୍ବୁଲାନ୍ସ ଚିହ୍ନଟ ହୋଇଛି। ତୁରନ୍ତ ଗ୍ରୀନ୍ କରିଡର୍ ଚାଲୁ କରାଯାଇଛି, ଦୟାକରି ରାସ୍ତା ଛାଡ଼ନ୍ତୁ।',
      sourceEngine: 'LOCAL_SIMULATION',
    },
  },
];

export interface TrafficSafetySample {
  id: 'helmet_school_zone' | 'compliant_highway' | 'junction_zebra';
  titleEn: string;
  titleOr: string;
  imageUrl: string;
  fallbackAnalysis: TrafficSafetyAnalysis;
}

export const TRAFFIC_SAFETY_SAMPLES: TrafficSafetySample[] = [
  {
    id: 'helmet_school_zone',
    titleEn: 'Helmet & School Zone Check',
    titleOr: 'ହେଲମେଟ୍ ଓ ସ୍କୁଲ୍ ଜୋନ୍ ଯାଞ୍ଚ',
    imageUrl: safetyCheckRiderImg,
    fallbackAnalysis: {
      complianceStatus: 'VIOLATION',
      overallScore: 34,
      helmetCheck: {
        detectedRiders: 2,
        withoutHelmetCount: 2,
        status: 'VIOLATION',
        detailEn: 'Both rider and pillion passenger on the two-wheeler are riding without BIS-certified helmets.',
        detailOr: 'ଦୁଇଚକିଆ ଯାନର ଚାଳକ ଏବଂ ପଛରେ ବସିଥିବା ଯାତ୍ରୀ ଉଭୟେ ହେଲମେଟ୍ ପିନ୍ଧି ନାହାନ୍ତି।',
      },
      zebraCrossingCheck: {
        status: 'OBSTRUCTED',
        detailEn: 'Two-wheeler has crossed past the stop line onto the painted pedestrian zebra crossing near a school zone.',
        detailOr: 'ଦୁଇଚକିଆ ଯାନଟି ଷ୍ଟପ୍ ଲାଇନ୍ ଅତିକ୍ରମ କରି ସ୍କୁଲ୍ ଜୋନ୍ ନିକଟସ୍ଥ ଜେବ୍ରା କ୍ରସିଂ ଉପରେ ଅଟକିଛି।',
      },
      roadSignage: [
        {
          signName: 'School Ahead Warning',
          meaningEn: 'Pedestrian school children crossing nearby — slow down and stay alert.',
          meaningOr: 'ଆଗରେ ବିଦ୍ୟାଳୟ ଅଛି — ଗାଡ଼ିର ଗତି କମ୍ କରନ୍ତୁ ଏବଂ ଛାତ୍ରଛାତ୍ରୀଙ୍କ ପ୍ରତି ସତର୍କ ରୁହନ୍ତୁ।',
        },
        {
          signName: 'Speed Limit 20 km/h',
          meaningEn: 'Mandatory maximum speed of 20 km/h inside the 500m school safety zone.',
          meaningOr: '୫୦୦ ମିଟର ସ୍କୁଲ୍ ଜୋନ୍ ମଧ୍ୟରେ ସର୍ବାଧିକ ଗତି ୨୦ କି.ମି./ଘଣ୍ଟା ରଖିବା ବାଧ୍ୟତାମୂଳକ।',
        },
      ],
      violationsFound: [
        {
          titleEn: 'Riding Without Helmet (Rider & Pillion)',
          titleOr: 'ବିନା ହେଲମେଟ୍‌ରେ ଯାତ୍ରା (ଚାଳକ ଓ ସହଯାତ୍ରୀ)',
          severity: 'HIGH',
          ruleReference: 'MV Act Sec. 129 / 194D',
        },
        {
          titleEn: 'Zebra Crossing Obstruction in School Zone',
          titleOr: 'ସ୍କୁଲ୍ ଜୋନ୍ ଜେବ୍ରା କ୍ରସିଂ ଅବରୋଧ',
          severity: 'MEDIUM',
          ruleReference: 'MV Driving Regulations Sec. 11',
        },
      ],
      safetyTipsEn: [
        'Always strap an ISI/BIS-certified helmet for both rider and pillion — it reduces fatal head injury risk by over 70%.',
        'Stop strictly behind the white stop line so school children can use the zebra crossing safely.',
        'Maintain 20 km/h or lower whenever passing a School Ahead sign.',
      ],
      safetyTipsOr: [
        'ଚାଳକ ଏବଂ ପଛରେ ବସିଥିବା ଯାତ୍ରୀ ସର୍ବଦା ISI ପ୍ରମାଣିତ ହେଲମେଟ୍ ପିନ୍ଧନ୍ତୁ — ଏହା ମୁଣ୍ଡରେ ଗୁରୁତର ଆଘାତରୁ ରକ୍ଷା କରେ।',
        'ଧଳା ଷ୍ଟପ୍ ଲାଇନ୍ ପଛରେ ଗାଡ଼ି ରଖନ୍ତୁ ଯାହାଫଳରେ ସ୍କୁଲ୍ ପିଲାମାନେ ନିରାପଦରେ ଜେବ୍ରା କ୍ରସିଂ ପାର ହୋଇପାରିବେ।',
        'ବିଦ୍ୟାଳୟ ସତର୍କତା ଚିହ୍ନ ଦେଖିଲେ ଗାଡ଼ିର ଗତି ୨୦ କି.ମି./ଘଣ୍ଟା ଭିତରେ ରଖନ୍ତୁ।',
      ],
      citizenAdvisoryEn: 'High-risk school zone violation detected: Two riders without helmets encroaching on a pedestrian zebra crossing under a 20 km/h limit.',
      citizenAdvisoryOr: 'ସ୍କୁଲ୍ ଜୋନ୍‌ରେ ଗୁରୁତର ସଡ଼କ ସୁରକ୍ଷା ଉଲ୍ଲଂଘନ: ଦୁଇଜଣ ବିନା ହେଲମେଟ୍‌ରେ ୨୦ କି.ମି. ସୀମା ଅଞ୍ଚଳର ଜେବ୍ରା କ୍ରସିଂ ଅବରୋଧ କରିଛନ୍ତି।',
      spokenSummaryEn: 'Violation detected. Two riders on a motorcycle are not wearing helmets and are blocking the school zone zebra crossing. Please wear ISI helmets and keep speed under 20 kilometers per hour.',
      spokenSummaryOr: 'ସଡ଼କ ନିୟମ ଉଲ୍ଲଂଘନ ଚିହ୍ନଟ ହୋଇଛି। ଦୁଇଚକିଆରେ ଦୁଇଜଣ ହେଲମେଟ୍ ପିନ୍ଧି ନାହାନ୍ତି ଏବଂ ସ୍କୁଲ୍ ଜୋନ୍ ଜେବ୍ରା କ୍ରସିଂ ଅବରୋଧ କରିଛନ୍ତି। ଦୟାକରି ହେଲମେଟ୍ ପିନ୍ଧନ୍ତୁ ଏବଂ ଗତି ୨୦ କିଲୋମିଟର ଭିତରେ ରଖନ୍ତୁ।',
      sourceEngine: 'LOCAL_SIMULATION',
    },
  },
  {
    id: 'compliant_highway',
    titleEn: 'Compliant Road & Speed Sign',
    titleOr: 'ନିୟମ ପାଳନ ଓ ଗତି ଚିହ୍ନ',
    imageUrl: lowTrafficRoadImg,
    fallbackAnalysis: {
      complianceStatus: 'SAFE',
      overallScore: 96,
      helmetCheck: {
        detectedRiders: 2,
        withoutHelmetCount: 0,
        status: 'COMPLIANT',
        detailEn: 'All visible two-wheeler riders are properly wearing full-face helmets and maintaining lane discipline.',
        detailOr: 'ଦୃଶ୍ୟମାନ ସମସ୍ତ ଦୁଇଚକିଆ ଚାଳକ ସଠିକ୍ ଭାବରେ ହେଲମେଟ୍ ପିନ୍ଧିଛନ୍ତି ଏବଂ ନିଜ ଲେନ୍‌ରେ ଚାଲୁଛନ୍ତି।',
      },
      zebraCrossingCheck: {
        status: 'NOT_VISIBLE',
        detailEn: 'Open arterial mid-block section with clear painted lane markings and unobstructed carriageways.',
        detailOr: 'ଖୋଲା ମୁଖ୍ୟ ରାସ୍ତାରେ ସ୍ପଷ୍ଟ ଲେନ୍ ଚିହ୍ନ ଅଛି ଏବଂ କୌଣସି ଅବରୋଧ ନାହିଁ।',
      },
      roadSignage: [
        {
          signName: 'Speed Limit 60 km/h',
          meaningEn: 'Maximum permitted speed for passenger cars on this urban arterial corridor is 60 km/h.',
          meaningOr: 'ଏହି ମୁଖ୍ୟ ସହର ରାସ୍ତାରେ ସର୍ବାଧିକ ଅନୁମୋଦିତ ଗତି ୬୦ କି.ମି./ଘଣ୍ଟା।',
        },
      ],
      violationsFound: [],
      safetyTipsEn: [
        'Keep at least a 2-second following gap behind vehicles ahead even in smooth traffic.',
        'Respect the posted 60 km/h urban arterial limit and watch for merging auto-rickshaws.',
        'Use turn indicators 30 meters prior to changing lanes.',
      ],
      safetyTipsOr: [
        'କମ୍ ଭିଡ଼ ଥିଲେ ମଧ୍ୟ ଆଗ ଗାଡ଼ି ଠାରୁ ନିରାପଦ ଦୂରତା ବଜାୟ ରଖନ୍ତୁ।',
        'ରାସ୍ତାରେ ଥିବା ୬୦ କି.ମି./ଘଣ୍ଟା ଗତି ସୀମା ମାନନ୍ତୁ ଏବଂ ଅଟୋ-ରିକ୍ସା ପ୍ରତି ସତର୍କ ରୁହନ୍ତୁ।',
        'ଲେନ୍ ବଦଳାଇବା ପୂର୍ବରୁ ଇଣ୍ଡିକେଟର୍ ବ୍ୟବହାର କରନ୍ତୁ।',
      ],
      citizenAdvisoryEn: 'Good road safety compliance observed. Riders are wearing helmets and traffic is following lane markings cleanly.',
      citizenAdvisoryOr: 'ଉତ୍ତମ ସଡ଼କ ସୁରକ୍ଷା ପାଳନ ଦେଖାଯାଇଛି। ଚାଳକମାନେ ହେଲମେଟ୍ ପିନ୍ଧିଛନ୍ତି ଏବଂ ଲେନ୍ ନିୟମ ମାନି ଚାଲୁଛନ୍ତି।',
      spokenSummaryEn: 'Road compliance looks safe with a score of 96. All detected riders are wearing helmets and obeying the 60 kilometers per hour corridor.',
      spokenSummaryOr: 'ସଡ଼କ ସୁରକ୍ଷା ସନ୍ତୋଷଜନକ ଅଛି। ସମସ୍ତ ଦୁଇଚକିଆ ଚାଳକ ହେଲମେଟ୍ ପିନ୍ଧିଛନ୍ତି ଏବଂ ୬୦ କି.ମି. ଗତି ସୀମା ମାନି ଚାଲୁଛନ୍ତି।',
      sourceEngine: 'LOCAL_SIMULATION',
    },
  },
  {
    id: 'junction_zebra',
    titleEn: 'Junction Zebra Obstruction',
    titleOr: 'ଛକ ଜେବ୍ରା କ୍ରସିଂ ଯାଞ୍ଚ',
    imageUrl: heavyJunctionJamImg,
    fallbackAnalysis: {
      complianceStatus: 'CAUTION',
      overallScore: 61,
      helmetCheck: {
        detectedRiders: 6,
        withoutHelmetCount: 1,
        status: 'VIOLATION',
        detailEn: 'Most riders are wearing helmets, though at least 1 pillion rider in the queue appears without protective headgear.',
        detailOr: 'ଅଧିକାଂଶ ଚାଳକ ହେଲମେଟ୍ ପିନ୍ଧିଛନ୍ତି, କିନ୍ତୁ ଭିଡ଼ ଭିତରେ ଅତିକମ୍‌ରେ ୧ ଜଣ ସହଯାତ୍ରୀ ବିନା ହେଲମେଟ୍‌ରେ ଅଛନ୍ତି।',
      },
      zebraCrossingCheck: {
        status: 'OBSTRUCTED',
        detailEn: 'Queued two-wheelers and auto-rickshaws have spilled onto the painted pedestrian zebra crossing at the red signal.',
        detailOr: 'ଲାଲ୍ ସିଗ୍ନାଲ୍ ସମୟରେ ଅଟୋ ଏବଂ ବାଇକ୍‌ଗୁଡ଼ିକ ପଥଚାରୀ ଜେବ୍ରା କ୍ରସିଂ ଉପରେ ଛିଡ଼ା ହୋଇଛନ୍ତି।',
      },
      roadSignage: [
        {
          signName: 'Red Traffic Signal Ahead',
          meaningEn: 'Vehicles must halt strictly behind the white stop line before the pedestrian crossing.',
          meaningOr: 'ଲାଲ୍ ସିଗ୍ନାଲ୍ ଥିଲେ ଧଳା ଷ୍ଟପ୍ ଲାଇନ୍ ପଛରେ ଗାଡ଼ି ଅଟକାଇବା ବାଧ୍ୟତାମୂଳକ।',
        },
      ],
      violationsFound: [
        {
          titleEn: 'Stop-Line & Zebra Crossing Encroachment',
          titleOr: 'ଷ୍ଟପ୍ ଲାଇନ୍ ଓ ଜେବ୍ରା କ୍ରସିଂ ଅତିକ୍ରମଣ',
          severity: 'MEDIUM',
          ruleReference: 'MV Driving Regulations Sec. 11',
        },
      ],
      safetyTipsEn: [
        'Do not enter a congested junction box unless the exit lane is clear to prevent gridlock.',
        'Keep the zebra crossing unobstructed for elderly pedestrians and students.',
        'Switch off engine idling during red signals exceeding 30 seconds to save fuel and cut emissions.',
      ],
      safetyTipsOr: [
        'ଆଗ ରାସ୍ତା ଖାଲି ନ ଥିଲେ ଛକ ଭିତରକୁ ପଶନ୍ତୁ ନାହିଁ — ଏହା ଜାମ ବଢ଼ାଏ।',
        'ବରିଷ୍ଠ ନାଗରିକ ଓ ଛାତ୍ରଛାତ୍ରୀଙ୍କ ପାଇଁ ଜେବ୍ରା କ୍ରସିଂ ସର୍ବଦା ଖାଲି ରଖନ୍ତୁ।',
        '୩୦ ସେକେଣ୍ଡ୍‌ରୁ ଅଧିକ ଲାଲ୍ ସିଗ୍ନାଲ୍ ଥିଲେ ଇଞ୍ଜିନ୍ ବନ୍ଦ କରି ଇନ୍ଧନ ବଞ୍ଚାନ୍ତୁ।',
      ],
      citizenAdvisoryEn: 'Caution advised at congested junction: vehicles are encroaching on the zebra crossing during red signal hold.',
      citizenAdvisoryOr: 'ଭିଡ଼ ଛକରେ ସତର୍କତା ଆବଶ୍ୟକ: ଲାଲ୍ ସିଗ୍ନାଲ୍ ସମୟରେ ଯାନବାହନ ଜେବ୍ରା କ୍ରସିଂ ଅବରୋଧ କରୁଛନ୍ତି।',
      spokenSummaryEn: 'Caution advised. Vehicles at this junction are blocking the pedestrian zebra crossing. Please stop behind the white line.',
      spokenSummaryOr: 'ସତର୍କତା ଆବଶ୍ୟକ। ଏହି ଛକରେ ଗାଡ଼ିଗୁଡ଼ିକ ଜେବ୍ରା କ୍ରସିଂ ଅବରୋଧ କରିଛନ୍ତି। ଦୟାକରି ଧଳା ଲାଇନ୍ ପଛରେ ରୁହନ୍ତୁ।',
      sourceEngine: 'LOCAL_SIMULATION',
    },
  },
];

export interface GreenCorridorPreset {
  id: string;
  vehicleType: 'AMBULANCE' | 'FIRE_ENGINE';
  unitCode: string;
  routeTitleEn: string;
  routeTitleOr: string;
  originEn: string;
  destinationEn: string;
  normalEtaMin: number;
  corridorEtaMin: number;
  distanceKm: number;
  intersections: Array<{
    nameEn: string;
    nameOr: string;
    distanceKm: number;
  }>;
}

export const GREEN_CORRIDOR_PRESETS: GreenCorridorPreset[] = [
  {
    id: 'gc-aiims-108',
    vehicleType: 'AMBULANCE',
    unitCode: '108-OD02-AMB-14',
    routeTitleEn: 'Vani Vihar Sq → AIIMS Bhubaneswar Trauma',
    routeTitleOr: 'ବାଣୀ ବିହାର ଛକ → ଏମ୍ସ ଭୁବନେଶ୍ୱର ଟ୍ରମା',
    originEn: 'Vani Vihar Square',
    destinationEn: 'AIIMS Bhubaneswar Emergency',
    normalEtaMin: 24,
    corridorEtaMin: 11,
    distanceKm: 10.6,
    intersections: [
      { nameEn: 'Acharya Vihar Overbridge', nameOr: 'ଆଚାର୍ଯ୍ୟ ବିହାର ଓଭରବ୍ରିଜ୍', distanceKm: 1.8 },
      { nameEn: 'Jaydev Vihar Junction', nameOr: 'ଜୟଦେବ ବିହାର ଛକ', distanceKm: 3.9 },
      { nameEn: 'Baramunda Fire Station Sq', nameOr: 'ବରମୁଣ୍ଡା ଫାୟାର୍ ଷ୍ଟେସନ୍ ଛକ', distanceKm: 6.7 },
      { nameEn: 'Khandagiri NH-16 Crossing', nameOr: 'ଖଣ୍ଡଗିରି ଏନ୍‌ଏଚ୍-୧୬ ଛକ', distanceKm: 8.9 },
      { nameEn: 'AIIMS Hospital Main Gate', nameOr: 'ଏମ୍ସ ହସ୍ପିଟାଲ୍ ମୁଖ୍ୟ ଫାଟକ', distanceKm: 10.6 },
    ],
  },
  {
    id: 'gc-scb-108',
    vehicleType: 'AMBULANCE',
    unitCode: '108-OD05-AMB-09',
    routeTitleEn: 'Badambadi Bus Stand → SCB Medical Cuttack',
    routeTitleOr: 'ବାଦାମବାଡ଼ି ବସ୍ ଷ୍ଟାଣ୍ଡ୍ → ଏସ୍‌ସିବି ମେଡିକାଲ୍ କଟକ',
    originEn: 'Badambadi Junction',
    destinationEn: 'SCB Medical College Emergency',
    normalEtaMin: 19,
    corridorEtaMin: 8,
    distanceKm: 5.4,
    intersections: [
      { nameEn: 'Link Road Madhupatna Sq', nameOr: 'ଲିଙ୍କ୍ ରୋଡ୍ ମଧୁପାଟଣା ଛକ', distanceKm: 1.4 },
      { nameEn: 'Dolamundai Traffic Point', nameOr: 'ଦୋଳମୁଣ୍ଡାଇ ଛକ', distanceKm: 2.7 },
      { nameEn: 'Ranihat Canal Bridge', nameOr: 'ରାଣୀହାଟ କେନାଲ୍ ବ୍ରିଜ୍', distanceKm: 4.1 },
      { nameEn: 'Mangalabag SCB Gate', nameOr: 'ମଙ୍ଗଳାବାଗ ଏସ୍‌ସିବି ଫାଟକ', distanceKm: 5.4 },
    ],
  },
  {
    id: 'gc-fire-kalpana',
    vehicleType: 'FIRE_ENGINE',
    unitCode: 'FIRE-OD02-TENDER-03',
    routeTitleEn: 'Kalpana Fire HQ → Rasulgarh Industrial Zone',
    routeTitleOr: 'କଳ୍ପନା ଫାୟାର୍ ଷ୍ଟେସନ୍ → ରସୁଲଗଡ଼ ଶିଳ୍ପାଞ୍ଚଳ',
    originEn: 'Kalpana Fire Station',
    destinationEn: 'Rasulgarh Industrial Estate',
    normalEtaMin: 18,
    corridorEtaMin: 7,
    distanceKm: 6.2,
    intersections: [
      { nameEn: 'Rajmahal Flyover Ramp', nameOr: 'ରାଜମହଲ ଫ୍ଲାଏଓଭର୍', distanceKm: 1.3 },
      { nameEn: 'Master Canteen Square', nameOr: 'ମାଷ୍ଟର୍ କ୍ୟାଣ୍ଟିନ୍ ଛକ', distanceKm: 2.8 },
      { nameEn: 'Vani Vihar NH Crossing', nameOr: 'ବାଣୀ ବିହାର ଏନ୍‌ଏଚ୍ ଛକ', distanceKm: 4.7 },
      { nameEn: 'Rasulgarh Square Entry', nameOr: 'ରସୁଲଗଡ଼ ଛକ ପ୍ରବେଶ', distanceKm: 6.2 },
    ],
  },
];

export function buildDefaultTrafficIncidents(): TrafficIncident[] {
  const now = Date.now();
  return [
    {
      id: 'inc-seed-1',
      hazardType: 'WATERLOGGING',
      severity: 'HIGH',
      status: 'ACTIVE',
      locationLabel: 'ISKON Temple Underpass, NH-16, Bhubaneswar',
      latitude: 20.2961,
      longitude: 85.8245,
      reporterRole: 'VOLUNTEER',
      description: 'Knee-deep rain waterlogging in service lane; two-wheelers advised to divert via Nayapalli flyover.',
      reportedAt: new Date(now - 18 * 60 * 1000).toISOString(),
      updatedAt: new Date(now - 18 * 60 * 1000).toISOString(),
    },
    {
      id: 'inc-seed-2',
      hazardType: 'ACCIDENT',
      severity: 'CRITICAL',
      status: 'DISPATCHED',
      locationLabel: 'Rasulgarh Square Flyover Down-Ramp',
      latitude: 20.2908,
      longitude: 85.8592,
      reporterRole: 'CITIZEN',
      description: 'Minor collision involving an auto-rickshaw and goods van blocking left lane. 108 Ambulance & PCR dispatched.',
      reportedAt: new Date(now - 34 * 60 * 1000).toISOString(),
      updatedAt: new Date(now - 12 * 60 * 1000).toISOString(),
    },
    {
      id: 'inc-seed-3',
      hazardType: 'FALLEN_TREE',
      severity: 'MODERATE',
      status: 'ACTIVE',
      locationLabel: 'Unit-6 Forest Park Road near Capital Hospital',
      latitude: 20.2584,
      longitude: 85.8253,
      reporterRole: 'VOLUNTEER',
      description: 'Large gulmohar branch obstructing one lane; ODRAF clearance team notified.',
      reportedAt: new Date(now - 52 * 60 * 1000).toISOString(),
      updatedAt: new Date(now - 45 * 60 * 1000).toISOString(),
    },
  ];
}

export function buildDefaultTrafficBusRoutes(): TrafficBusRoute[] {
  const nowIso = new Date().toISOString();
  return [
    {
      id: 'route-mo-16',
      routeCode: 'MO-16',
      routeName: 'Master Canteen – Infocity Express',
      busType: 'PUBLIC_BUS',
      origin: 'Master Canteen Terminal',
      destination: 'Infocity Patia',
      nextStop: 'Jaydev Vihar Square',
      scheduledTime: '08:15 AM · Every 10 min',
      etaMinutes: 4,
      arrivalStatus: 'ON_TIME',
      crowdLevel: 'MEDIUM',
      seatsAvailable: 14,
      updatedAt: nowIso,
    },
    {
      id: 'route-mo-11',
      routeCode: 'MO-11',
      routeName: 'Nandankanan – Lingaraj Temple',
      busType: 'PUBLIC_BUS',
      origin: 'Nandankanan Gate',
      destination: 'Lingaraj Temple Sq',
      nextStop: 'KIIT Square',
      scheduledTime: '08:20 AM · Every 12 min',
      etaMinutes: 11,
      arrivalStatus: 'CROWDED',
      crowdLevel: 'FULL',
      seatsAvailable: 0,
      updatedAt: nowIso,
    },
    {
      id: 'route-mo-20',
      routeCode: 'MO-20',
      routeName: 'Khordha – Baramunda ISBT',
      busType: 'PUBLIC_BUS',
      origin: 'Khordha New Bus Stand',
      destination: 'Baramunda ISBT',
      nextStop: 'Khandagiri Square',
      scheduledTime: '08:30 AM · Every 15 min',
      etaMinutes: 16,
      arrivalStatus: 'DELAYED',
      crowdLevel: 'LOW',
      seatsAvailable: 26,
      updatedAt: nowIso,
    },
    {
      id: 'route-sb-04',
      routeCode: 'SB-04',
      routeName: 'DAV Unit-8 Morning School Shuttle',
      busType: 'SCHOOL_BUS',
      origin: 'Patia Big Bazaar',
      destination: 'DAV Public School Unit-8',
      nextStop: 'Unit-8 School Gate Approach',
      scheduledTime: '07:45 AM · School Shift',
      etaMinutes: 3,
      arrivalStatus: 'ON_TIME',
      crowdLevel: 'MEDIUM',
      seatsAvailable: 8,
      schoolZoneName: 'DAV Unit-8 & Stewart School Zone',
      distanceToSchoolZoneM: 320,
      updatedAt: nowIso,
    },
    {
      id: 'route-sb-12',
      routeCode: 'SB-12',
      routeName: 'Kendriya Vidyalaya-1 Safe Route',
      busType: 'SCHOOL_BUS',
      origin: 'Saheed Nagar Colony',
      destination: 'KV-1 Unit-9 Campus',
      nextStop: 'Rupali Square',
      scheduledTime: '07:50 AM · School Shift',
      etaMinutes: 7,
      arrivalStatus: 'ON_TIME',
      crowdLevel: 'LOW',
      seatsAvailable: 15,
      schoolZoneName: 'KV-1 Unit-9 School Corridor',
      distanceToSchoolZoneM: 780,
      updatedAt: nowIso,
    },
  ];
}

export function loadLocalTrafficIncidents(): TrafficIncident[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_INCIDENTS);
    if (!raw) return buildDefaultTrafficIncidents();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as TrafficIncident[];
    }
    return buildDefaultTrafficIncidents();
  } catch {
    return buildDefaultTrafficIncidents();
  }
}

export function saveLocalTrafficIncidents(incidents: TrafficIncident[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_INCIDENTS, JSON.stringify(incidents));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalTrafficBusRoutes(): TrafficBusRoute[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_BUS_ROUTES);
    if (!raw) return buildDefaultTrafficBusRoutes();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as TrafficBusRoute[];
    }
    return buildDefaultTrafficBusRoutes();
  } catch {
    return buildDefaultTrafficBusRoutes();
  }
}

export function saveLocalTrafficBusRoutes(routes: TrafficBusRoute[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_BUS_ROUTES, JSON.stringify(routes));
  } catch {
    // Ignore storage quota errors
  }
}

export function computeGreenSecondsForCongestion(level: TrafficCongestionLevel): number {
  switch (level) {
    case 'LOW':
      return 15;
    case 'MODERATE':
      return 30;
    case 'HIGH':
      return 45;
    case 'CRITICAL':
      return 60;
  }
}

export function computeAdaptiveSignalPlan(
  analysis: TrafficDensityAnalysis | null,
  monitoredLane: TrafficDirection
): Record<TrafficDirection, { greenSeconds: number; congestion: TrafficCongestionLevel }> {
  const defaultPlan: Record<TrafficDirection, { greenSeconds: number; congestion: TrafficCongestionLevel }> = {
    NORTH: { greenSeconds: 20, congestion: 'LOW' },
    EAST: { greenSeconds: 25, congestion: 'MODERATE' },
    SOUTH: { greenSeconds: 20, congestion: 'LOW' },
    WEST: { greenSeconds: 25, congestion: 'MODERATE' },
  };
  if (!analysis) return defaultPlan;

  const clampedGreen = Math.max(
    15,
    Math.min(60, Math.round(analysis.recommendedGreenSeconds || computeGreenSecondsForCongestion(analysis.congestionLevel)))
  );

  defaultPlan[monitoredLane] = {
    greenSeconds: clampedGreen,
    congestion: analysis.congestionLevel,
  };
  return defaultPlan;
}

/**
 * Converts a local/bundled image URL (or data URL) into a compressed JPEG data URL
 * suitable for fast Gemini Vision analysis.
 */
export function imageUrlToJpegDataUrl(url: string, maxDim = 1100): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const w = Math.max(1, Math.round((img.naturalWidth || 800) * scale));
      const h = Math.max(1, Math.round((img.naturalHeight || 600) * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => reject(new Error('Failed to load image for analysis'));
    img.src = url;
  });
}

/**
 * Extracts a crisp representative frame from an uploaded traffic video clip.
 */
export function extractVideoFrameDataUrl(file: File, maxDim = 1100): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';

    const cleanup = () => {
      URL.revokeObjectURL(objectUrl);
      video.removeAttribute('src');
      video.load();
    };

    const captureFrame = () => {
      try {
        const vw = video.videoWidth || 960;
        const vh = video.videoHeight || 540;
        const scale = Math.min(1, maxDim / Math.max(vw, vh));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(vw * scale));
        canvas.height = Math.max(1, Math.round(vh * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          cleanup();
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        cleanup();
        resolve(dataUrl);
      } catch (err) {
        cleanup();
        reject(err instanceof Error ? err : new Error('Could not capture frame from video'));
      }
    };

    video.onloadedmetadata = () => {
      const targetTime = Number.isFinite(video.duration) && video.duration > 0.6 ? Math.min(1.0, video.duration * 0.25) : 0;
      if (targetTime > 0) {
        video.currentTime = targetTime;
      } else {
        video.onloadeddata = captureFrame;
      }
    };
    video.onseeked = captureFrame;
    video.onerror = () => {
      cleanup();
      reject(new Error('Unsupported video format. Please upload an MP4/WebM clip or a road photo.'));
    };
    video.src = objectUrl;
  });
}
