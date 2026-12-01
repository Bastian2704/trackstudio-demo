<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Enums\ReviewDecision;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class StoreVersionReviewRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, array<int, mixed>> */
    public function rules(): array
    {
        return [
            'decision' => ['bail', 'required', 'string', Rule::enum(ReviewDecision::class)],
            // Un texto en blanco llega como null y cae en required_if.
            'body' => ['bail', 'nullable', 'required_if:decision,'.ReviewDecision::CambiosPedidos->value, 'string', 'max:2000'],
        ];
    }
}
