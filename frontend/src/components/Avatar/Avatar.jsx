import { avatarColor, initials } from '../../lib/format.js';
import styles from './Avatar.module.css';

export default function Avatar({ person, size = 40, ring = false }) {
    if (!person) return null;
    return (
        <span
            aria-hidden="true"
            className={ring ? `${styles.avatar} ${styles.ring}` : styles.avatar}
            style={{
                width: size,
                height: size,
                fontSize: Math.round(size * 0.4),
                background: avatarColor(person.id),
            }}
        >
            {initials(person.firstName, person.lastName)}
        </span>
    );
}
