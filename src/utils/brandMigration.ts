const LEGACY_KEY_MAP: ReadonlyArray<readonly [string, string]> = [
  ['gramin_sahayak_sign_cache_v1', 'sahayata_hub_sign_cache_v1'],
  ['gramin_sahayak_routine_wake_v1', 'sahayata_hub_routine_wake_v1'],
  ['gramin_sahayak_routine_agenda_v1', 'sahayata_hub_routine_agenda_v1'],
  ['gramin_sahayak_routine_bedtime_v1', 'sahayata_hub_routine_bedtime_v1'],
  ['gramin_sahayak_routine_briefing_v1', 'sahayata_hub_routine_briefing_v1'],
  ['gramin_sahayak_rojgar_bazar_v1', 'sahayata_hub_rojgar_bazar_v1'],
  ['gramin_sahayak_crop_health_monitor_v1', 'sahayata_hub_crop_health_monitor_v1'],
  ['gramin_sahayak_mdm_v2', 'sahayata_hub_mdm_v2'],
  ['gramin_sahayak_student_planner_tasks_v1', 'sahayata_hub_student_planner_tasks_v1'],
  ['gramin_sahayak_student_pomodoro_stats_v1', 'sahayata_hub_student_pomodoro_stats_v1'],
  ['gramin_sahayak_user_role_v1', 'sahayata_hub_user_role_v1'],
  ['gramin_sahayak_timetable_config_v2', 'sahayata_hub_timetable_config_v2'],
  ['gramin_sahayak_timetable_result_v2', 'sahayata_hub_timetable_result_v2'],
  ['gramin_sahayak_swasthya_meds_v1', 'sahayata_hub_swasthya_meds_v1'],
  ['gramin_sahayak_swasthya_med_logs_v1', 'sahayata_hub_swasthya_med_logs_v1'],
  ['gramin_sahayak_swasthya_activity_v1', 'sahayata_hub_swasthya_activity_v1'],
  ['gramin_sahayak_swasthya_medical_id_v1', 'sahayata_hub_swasthya_medical_id_v1'],
  ['gramin_sahayak_swasthya_contacts_v1', 'sahayata_hub_swasthya_contacts_v1'],
  ['gramin_sahayak_last_weather_v1', 'sahayata_hub_last_weather_v1'],
  ['gramin_sahayak_omr_batch_v1', 'sahayata_hub_omr_batch_v1'],
];

/**
 * One-time lossless migration from legacy pre-rebrand storage keys
 * into School Sahayak keys so users retain all saved schedules, MDM bills, and roles.
 */
export function migrateLegacyStorageKeys(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    for (const [legacyKey, nextKey] of LEGACY_KEY_MAP) {
      if (window.localStorage.getItem(nextKey) === null) {
        const legacyVal = window.localStorage.getItem(legacyKey);
        if (legacyVal !== null) {
          window.localStorage.setItem(nextKey, legacyVal);
        }
      }
    }
  } catch {
    // Ignore storage access errors in restricted modes
  }
}
