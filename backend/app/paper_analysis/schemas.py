from __future__ import annotations

from typing import Optional

from pydantic import BaseModel

from .models.enums import Severity


class ViolationSchema(BaseModel):
    rule_id: str
    severity: Severity
    message: str
    suggestion: str = ""
    location: str = ""
    start_line: Optional[int] = None
    end_line: Optional[int] = None

    @classmethod
    def from_violation(cls, v) -> "ViolationSchema":
        return cls(
            rule_id=v.rule_id,
            severity=v.severity,
            message=v.message,
            suggestion=v.suggestion,
            location=v.location,
            start_line=v.start_line,
            end_line=v.end_line,
        )


class RuleResultSchema(BaseModel):
    rule_id: str
    passed: bool
    violations: list[ViolationSchema]

    @classmethod
    def from_rule_result(cls, r) -> "RuleResultSchema":
        return cls(
            rule_id=r.rule_id,
            passed=r.passed,
            violations=[ViolationSchema.from_violation(v) for v in r.violations],
        )


class FormatReportSchema(BaseModel):
    is_compliant: bool
    summary: str
    total_rules_checked: int
    passed_rules_count: int
    failed_rules_count: int
    violations: list[ViolationSchema]
    rule_results: list[RuleResultSchema]

    @classmethod
    def from_report(cls, report) -> "FormatReportSchema":
        return cls(
            is_compliant=report.is_compliant,
            summary=report.summary,
            total_rules_checked=report.total_rules_checked,
            passed_rules_count=report.passed_rules_count,
            failed_rules_count=report.failed_rules_count,
            violations=[ViolationSchema.from_violation(v) for v in report.violations],
            rule_results=[RuleResultSchema.from_rule_result(r) for r in report.rule_results],
        )


class ReferenceReportSchema(BaseModel):
    is_compliant: bool
    summary: str
    total_rules_checked: int
    total_references_checked: int
    references_with_issues: int
    violations: list[ViolationSchema]
    rule_results: list[RuleResultSchema]

    @classmethod
    def from_report(cls, report) -> "ReferenceReportSchema":
        return cls(
            is_compliant=report.is_compliant,
            summary=report.summary,
            total_rules_checked=report.total_rules_checked,
            total_references_checked=report.total_references_checked,
            references_with_issues=report.references_with_issues,
            violations=[ViolationSchema.from_violation(v) for v in report.violations],
            rule_results=[RuleResultSchema.from_rule_result(r) for r in report.rule_results],
        )
