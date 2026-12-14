package com.company.chatbot;

import com.company.chatbot.controller.AuthController;
import com.company.chatbot.controller.DepartmentController;
import com.company.chatbot.entity.Achievement;
import com.company.chatbot.entity.Department;
import com.company.chatbot.entity.User;
import com.company.chatbot.repository.AchievementRepository;
import com.company.chatbot.repository.DepartmentRepository;
import com.company.chatbot.repository.PasswordResetTokenRepository;
import com.company.chatbot.repository.UserAchievementRepository;
import com.company.chatbot.repository.UserRepository;
import com.company.chatbot.security.JwtService;
import com.company.chatbot.service.GamificationService;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class ParityTests {

    @Test
    void authValidationRejectsWeakPasswordAndExposesConfig() {
        UserRepository userRepo = mock(UserRepository.class);
        PasswordResetTokenRepository resetRepo = mock(PasswordResetTokenRepository.class);
        AuthController auth = new AuthController(userRepo, resetRepo, new BCryptPasswordEncoder(), new JwtService("test-secret-32-bytes-minimum-1234", 60000, 120000), null);

        ResponseEntity<?> cfg = auth.getAuthConfig();
        assertEquals(200, cfg.getStatusCode().value());
        @SuppressWarnings("unchecked")
        Map<String, Object> cfgBody = (Map<String, Object>) cfg.getBody();
        assertNotNull(cfgBody);
        assertTrue(cfgBody.containsKey("googleSignIn"));

        ResponseEntity<?> regRes = auth.register(Map.of(
                "username", "alice1",
                "email", "alice@company.com",
                "password", "short",
                "fullName", "Alice",
                "department", "Engineering"
        ));
        assertEquals(400, regRes.getStatusCode().value());
        @SuppressWarnings("unchecked")
        Map<String, Object> err = (Map<String, Object>) regRes.getBody();
        assertEquals("VALIDATION", err.get("code"));
    }

    @Test
    void departmentsEndpointReturnsActiveList() {
        DepartmentRepository deptRepo = mock(DepartmentRepository.class);
        Department eng = new Department();
        eng.setName("Engineering");
        eng.setActive(true);
        when(deptRepo.findByActiveTrueOrderByNameAsc()).thenReturn(List.of(eng));

        DepartmentController ctrl = new DepartmentController(deptRepo);
        ResponseEntity<List<Department>> res = ctrl.listActiveDepartments();
        assertEquals(1, res.getBody().size());
        assertEquals("Engineering", res.getBody().get(0).getName());
    }

    @Test
    void gamificationStreakAndAchievementCompletion() {
        UserRepository userRepo = mock(UserRepository.class);
        AchievementRepository achRepo = mock(AchievementRepository.class);
        UserAchievementRepository uaRepo = mock(UserAchievementRepository.class);

        User user = new User();
        user.setId(1L);
        user.setUsername("bob");
        user.setTimezone("Asia/Kolkata");
        user.setMessagesSent(1);
        user.setTotalPoints(0);
        user.setLevel(1);

        Achievement firstSteps = new Achievement();
        firstSteps.setId(1L);
        firstSteps.setName("First Steps");
        firstSteps.setPointsReward(10);
        firstSteps.setType(Achievement.AchievementType.MESSAGES_SENT);
        firstSteps.setTargetValue(1);

        when(achRepo.findAll()).thenReturn(List.of(firstSteps));
        when(uaRepo.findByUserAndAchievement(any(), any())).thenReturn(Optional.empty());

        GamificationService svc = new GamificationService(userRepo, achRepo, uaRepo);
        int pts = svc.awardPointsForMessage(user);
        assertEquals(10, pts);
        assertEquals(1, user.getStreakDays());

        List<Achievement> earned = svc.checkAndAwardAchievements(user);
        assertEquals(1, earned.size());
        assertEquals("First Steps", earned.get(0).getName());
    }
}
