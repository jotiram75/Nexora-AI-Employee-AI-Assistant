package com.company.chatbot.controller;

import com.company.chatbot.entity.Department;
import com.company.chatbot.repository.DepartmentRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/departments")
@RequiredArgsConstructor
public class DepartmentController {

    private final DepartmentRepository departmentRepository;

    @GetMapping
    public ResponseEntity<List<Department>> listActiveDepartments() {
        return ResponseEntity.ok(departmentRepository.findByActiveTrueOrderByNameAsc());
    }
}
