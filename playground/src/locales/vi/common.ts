import { TranslationResource } from '@omipos/i18n';

export default {
    greeting: 'Xin chào, {{name}}!',
    items: {
        other: '{{count}} mục',
    },
    title: 'Phát triển bản dịch theo thời gian thực',
    textWithHtml: 'Đây là một văn bản <strong>đậm</strong> với <em>HTML</em>. {{name}}.',
    weekdays: ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'],
} as const satisfies TranslationResource;
