def get_fallback_risk(structure_type, severe_count, moderate_count, minor_count, weather_text):
    """
    This is our guaranteed working Brain. It uses hardcoded engineering rules.
    """
    # Check for rain in the weather text
    has_heavy_rain = "rain" in weather_text.lower() or "mm" in weather_text.lower()
    
    # Logic Rules
    if severe_count > 0 and has_heavy_rain:
        return "Priority: Urgent. Reason: Severe cracks combined with heavy rain risk water reaching the steel. Action: Inspect within 48 hours and consider limiting heavy vehicle use."
    
    elif severe_count > 0:
        return "Priority: High. Reason: Severe structural cracking requires immediate attention. Action: Arrange for an inspection by a qualified engineer within 7 days."
        
    elif moderate_count > 0 and has_heavy_rain:
        return "Priority: High. Reason: Moderate cracks with significant rainfall can lead to water ingress. Action: Arrange for an inspection within 7 days."
        
    elif moderate_count > 0:
        return "Priority: Medium. Reason: Moderate cracks observed but dry conditions slow degradation. Action: Schedule an inspection within 30 days."
        
    elif minor_count > 0 and has_heavy_rain:
        return "Priority: Medium. Reason: Minor cracking combined with heavy monsoon rain. Action: Schedule an inspection within 30 days."
        
    else:
        return "Priority: Low. Reason: Minor surface cracks with no environmental stressors. Action: Monitor at next scheduled inspection."

# --- TEST BLOCK ---
if __name__ == "__main__":
    print("Testing Fallback Rules:")
    print(get_fallback_risk("Bridge", severe_count=3, moderate_count=1, minor_count=0, weather_text="140mm rain, coastal"))
    print(get_fallback_risk("Building", severe_count=0, moderate_count=0, minor_count=1, weather_text="Dry week"))