<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Enums\PeriodType;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class ShowDashboardMetricsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, array<int, mixed>> */
    public function rules(): array
    {
        return [
            'period' => ['sometimes', Rule::enum(PeriodType::class)],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'period.enum' => 'El periodo debe ser «week» o «month».',
        ];
    }

    /** Sin periodo, el mes. */
    public function periodType(): PeriodType
    {
        return PeriodType::from($this->validated('period', PeriodType::Month->value));
    }
}
